import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { diffBlockKinds } from '@/lib/presentations/sections'
import type { Page, SectionNode } from '@/lib/presentations/types'
import { blocksInUse, isValidSectionRoot, isValidTemplateShape, templatesInUse } from '@/lib/presentations/validate'

type PresentationRole = 'admin' | 'editor' | 'presenter'

async function getAdminClient(allowedRoles: PresentationRole[]): Promise<SupabaseClient | null> {
  try {
    const client = await createServerClient()
    const { data: { user } } = await client.auth.getUser()
    if (!user) return null
    const { data } = await client.from('admins').select('user_id, role').eq('user_id', user.id).maybeSingle()
    if (!data || (data.role !== 'superadmin' && !allowedRoles.includes(data.role as PresentationRole))) return null
    return client
  } catch {
    return null
  }
}

// GET /api/admin/presentation_templates?id=X — single template
// GET /api/admin/presentation_templates — every template
export async function GET(req: NextRequest) {
  const db = await getAdminClient(['admin', 'editor', 'presenter'])
  if (!db) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const id = req.nextUrl.searchParams.get('id')

  if (id) {
    const { data, error } = await db.from('presentation_templates').select('*').eq('id', id).maybeSingle()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data)
  }

  const { data, error } = await db.from('presentation_templates').select('*').order('name')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

// POST /api/admin/presentation_templates — create a template
export async function POST(req: NextRequest) {
  const db = await getAdminClient(['admin', 'presenter'])
  if (!db) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json()
  if (!isValidTemplateShape(body)) {
    return NextResponse.json({ error: 'name and root (a valid section tree with unique leaf ids, percentages summing to 100 per split) are required' }, { status: 400 })
  }

  const { data: { user } } = await db.auth.getUser()
  const { data, error } = await db.from('presentation_templates').insert({
    name: body.name.trim(),
    root: body.root,
    created_by: user?.id,
  }).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

// Shared by PATCH (sections/leaf-kind change) and DELETE — both need "which presentations reference
// this template" before a mutation that would invalidate those presentations' pages. Not
// transactional against the write that follows (a presentation could start referencing the template
// between this check and the subsequent update/delete) — acceptable at this table's current
// scale/traffic (admin-only, low write volume); revisit with a DB-level constraint if that stops
// being true.
async function findReferencingTopics(db: SupabaseClient, templateId: string): Promise<{ topics: string[] } | { error: string }> {
  const { data: presentations, error } = await db.from('presentations').select('topic_id, pages')
  if (error) return { error: error.message }
  return { topics: templatesInUse((presentations ?? []) as { topic_id: string; pages: Page[] }[], templateId) }
}

async function findTopicsUsingBlocks(
  db: SupabaseClient, templateId: string, refs: { leafId: string; blockId: string }[],
): Promise<{ topics: string[] } | { error: string }> {
  const { data: presentations, error } = await db.from('presentations').select('topic_id, pages')
  if (error) return { error: error.message }
  return { topics: blocksInUse((presentations ?? []) as { topic_id: string; pages: Page[] }[], templateId, refs) }
}

// PATCH /api/admin/presentation_templates — update a template's name/root
export async function PATCH(req: NextRequest) {
  const db = await getAdminClient(['admin', 'presenter'])
  if (!db) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json()
  const { id, ...rest } = body as { id?: string; name?: unknown; root?: unknown }
  if (!id?.trim()) return NextResponse.json({ error: 'id is required' }, { status: 400 })

  // Cheap synchronous checks first so an invalid name/root shape 400s immediately instead of
  // paying for the leaf-kind-change-in-use lookup below on a request that's invalid anyway.
  const fields: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (rest.name !== undefined) {
    if (typeof rest.name !== 'string' || !rest.name.trim()) {
      return NextResponse.json({ error: 'name must be a non-empty string' }, { status: 400 })
    }
    fields.name = rest.name.trim()
  }
  if (rest.root !== undefined) {
    if (!isValidSectionRoot(rest.root)) {
      return NextResponse.json({ error: 'root must be a valid section tree with unique leaf ids, percentages summing to 100 per split' }, { status: 400 })
    }

    const { data: current } = await db.from('presentation_templates').select('root').eq('id', id).maybeSingle()
    if (current?.root) {
      const changedRefs = diffBlockKinds(current.root as SectionNode, rest.root)
      if (changedRefs.length > 0) {
        const result = await findTopicsUsingBlocks(db, id, changedRefs)
        if ('error' in result) return NextResponse.json({ error: result.error }, { status: 500 })
        if (result.topics.length > 0) {
          return NextResponse.json(
            { error: `Changing these sections' kind would affect presentations already using them: ${result.topics.join(', ')}` },
            { status: 409 },
          )
        }
      }
    }

    fields.root = rest.root
  }

  const { data, error } = await db.from('presentation_templates').update(fields).eq('id', id).select().maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

// DELETE /api/admin/presentation_templates?id=X — blocked with 409 if any presentation page uses it
export async function DELETE(req: NextRequest) {
  const db = await getAdminClient(['admin', 'presenter'])
  if (!db) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  const result = await findReferencingTopics(db, id)
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 500 })
  if (result.topics.length > 0) {
    return NextResponse.json(
      { error: `Template is in use by: ${result.topics.join(', ')}` },
      { status: 409 },
    )
  }

  const { error } = await db.from('presentation_templates').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
