import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isValidPages } from '@/lib/presentations/validate'
import { collectLeaves } from '@/lib/presentations/sections'
import type { SectionLeaf, SectionNode } from '@/lib/presentations/types'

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

async function validatePages(db: SupabaseClient, pages: unknown): Promise<string | null> {
  const { data: templates } = await db.from('presentation_templates').select('id, root')
  const knownIds = new Set((templates ?? []).map((t) => t.id as string))
  const leavesById = new Map<string, Map<string, SectionLeaf>>(
    (templates ?? []).map((t) => [t.id as string, collectLeaves(t.root as SectionNode)]),
  )
  if (!isValidPages(pages, knownIds, leavesById)) {
    return 'pages must be a non-empty array of {template_id (an existing template), leaves: object keyed by leaf id with {content matching that leaf\'s kind, style?: object}, notes?: string, transition?: none|fade|slide|zoom}, with every required leaf non-empty'
  }
  return null
}

// GET /api/admin/presentations?topicId=X — the full row for one topic
// GET /api/admin/presentations — every presentation, topic_id/published only (overview)
export async function GET(req: NextRequest) {
  const db = await getAdminClient(['admin', 'editor', 'presenter'])
  if (!db) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const topicId = req.nextUrl.searchParams.get('topicId')

  if (topicId) {
    const { data, error } = await db
      .from('presentations')
      .select('topic_id, pages, published, created_at, last_updated')
      .eq('topic_id', topicId)
      .maybeSingle()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data)
  }

  const { data, error } = await db.from('presentations').select('topic_id, published, last_updated')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

// POST /api/admin/presentations — import/upsert a presentation for a topic (published:false)
export async function POST(req: NextRequest) {
  const db = await getAdminClient(['admin', 'presenter'])
  if (!db) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json()
  const { topic_id, pages } = body as { topic_id?: string; pages?: unknown }

  if (!topic_id?.trim()) return NextResponse.json({ error: 'topic_id is required' }, { status: 400 })
  const validationError = await validatePages(db, pages)
  if (validationError) return NextResponse.json({ error: validationError }, { status: 400 })

  const { error } = await db.from('presentations').upsert({
    topic_id, pages, published: false, last_updated: new Date().toISOString(),
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

// PATCH /api/admin/presentations — toggle published, or replace pages, for a topic
export async function PATCH(req: NextRequest) {
  const db = await getAdminClient(['admin', 'presenter'])
  if (!db) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json()
  const { topic_id, published, pages } = body as { topic_id?: string; published?: boolean; pages?: unknown }
  if (!topic_id?.trim()) return NextResponse.json({ error: 'topic_id is required' }, { status: 400 })

  const fields: Record<string, unknown> = { last_updated: new Date().toISOString() }
  if (published !== undefined) fields.published = published
  if (pages !== undefined) {
    const validationError = await validatePages(db, pages)
    if (validationError) return NextResponse.json({ error: validationError }, { status: 400 })
    fields.pages = pages
  }

  const { error } = await db.from('presentations').update(fields).eq('topic_id', topic_id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

// DELETE /api/admin/presentations?topicId=X
export async function DELETE(req: NextRequest) {
  const db = await getAdminClient(['admin', 'presenter'])
  if (!db) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const topicId = req.nextUrl.searchParams.get('topicId')
  if (!topicId) return NextResponse.json({ error: 'topicId required' }, { status: 400 })

  const { error } = await db.from('presentations').delete().eq('topic_id', topicId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
