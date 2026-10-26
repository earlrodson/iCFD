import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { LAYOUTS, type Page } from '@/lib/presentations/types'
import { isValidStyle, isValidTemplateShape, templatesInUse } from '@/lib/presentations/validate'

type PresentationRole = 'admin' | 'editor' | 'presenter'

async function getAdminClient(allowedRoles: PresentationRole[]): Promise<SupabaseClient | null> {
  try {
    const client = await createServerClient()
    const { data: { user } } = await client.auth.getUser()
    if (!user) return null
    const { data } = await client.from('admins').select('user_id, role').eq('user_id', user.id).maybeSingle()
    if (!data || !allowedRoles.includes(data.role as PresentationRole)) return null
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
    return NextResponse.json({ error: 'name, layout (valid kind), and an optional default_style with known keys are required' }, { status: 400 })
  }

  const { data: { user } } = await db.auth.getUser()
  const { data, error } = await db.from('presentation_templates').insert({
    name: body.name.trim(),
    layout: body.layout,
    default_style: body.default_style ?? {},
    created_by: user?.id,
  }).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

// PATCH /api/admin/presentation_templates — update a template's name/layout/default_style
export async function PATCH(req: NextRequest) {
  const db = await getAdminClient(['admin', 'presenter'])
  if (!db) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json()
  const { id, ...rest } = body as { id?: string; name?: unknown; layout?: unknown; default_style?: unknown }
  if (!id?.trim()) return NextResponse.json({ error: 'id is required' }, { status: 400 })

  const fields: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (rest.name !== undefined) {
    if (typeof rest.name !== 'string' || !rest.name.trim()) {
      return NextResponse.json({ error: 'name must be a non-empty string' }, { status: 400 })
    }
    fields.name = rest.name.trim()
  }
  if (rest.layout !== undefined) {
    if (typeof rest.layout !== 'string' || !(LAYOUTS as readonly string[]).includes(rest.layout)) {
      return NextResponse.json({ error: 'layout must be a valid layout kind' }, { status: 400 })
    }

    const { data: current } = await db.from('presentation_templates').select('layout').eq('id', id).maybeSingle()
    if (current && current.layout !== rest.layout) {
      const { data: presentations, error: lookupError } = await db.from('presentations').select('topic_id, pages')
      if (lookupError) return NextResponse.json({ error: lookupError.message }, { status: 500 })
      const referencing = templatesInUse((presentations ?? []) as { topic_id: string; pages: Page[] }[], id)
      if (referencing.length > 0) {
        return NextResponse.json(
          { error: `Changing layout would affect presentations already using this template: ${referencing.join(', ')}` },
          { status: 409 },
        )
      }
    }

    fields.layout = rest.layout
  }
  if (rest.default_style !== undefined) {
    if (!isValidStyle(rest.default_style)) {
      return NextResponse.json({ error: 'default_style has unknown keys' }, { status: 400 })
    }
    fields.default_style = rest.default_style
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

  const { data: presentations, error: lookupError } = await db.from('presentations').select('topic_id, pages')
  if (lookupError) return NextResponse.json({ error: lookupError.message }, { status: 500 })

  const referencing = templatesInUse(
    (presentations ?? []) as { topic_id: string; pages: Page[] }[],
    id,
  )

  if (referencing.length > 0) {
    return NextResponse.json(
      { error: `Template is in use by: ${referencing.join(', ')}` },
      { status: 409 },
    )
  }

  const { error } = await db.from('presentation_templates').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
