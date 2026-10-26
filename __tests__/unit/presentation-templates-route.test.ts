import { describe, it, expect, vi } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('@/lib/supabase/server', () => ({ createServerClient: vi.fn() }))

import { createServerClient } from '@/lib/supabase/server'
import { PATCH, DELETE } from '@/app/api/admin/presentation_templates/route'

const TEMPLATE_ROW = { id: 't1', name: 'Quote', layout: 'quote', default_style: {} }

function mockDb({
  presentations, templateRow = TEMPLATE_ROW,
}: {
  presentations: { topic_id: string; pages: { template_id: string }[] }[]
  templateRow?: typeof TEMPLATE_ROW
}) {
  return {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'admin-1' } } }) },
    from: (table: string) => {
      if (table === 'admins') {
        return { select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { user_id: 'admin-1', role: 'admin' }, error: null }) }) }) }
      }
      if (table === 'presentation_templates') {
        const chain = {
          select: () => chain,
          update: () => chain,
          delete: () => chain,
          eq: () => chain,
          maybeSingle: () => Promise.resolve({ data: templateRow, error: null }),
          then: (resolve: (v: unknown) => unknown) => Promise.resolve({ error: null }).then(resolve),
        }
        return chain
      }
      if (table === 'presentations') {
        return { select: () => Promise.resolve({ data: presentations, error: null }) }
      }
      throw new Error(`unexpected table: ${table}`)
    },
  }
}

function mockRequest(body?: unknown): NextRequest {
  return { json: async () => body } as unknown as NextRequest
}

function use(db: ReturnType<typeof mockDb>) {
  vi.mocked(createServerClient).mockResolvedValue(db as unknown as Awaited<ReturnType<typeof createServerClient>>)
}

describe('PATCH /api/admin/presentation_templates — layout-change guard', () => {
  it('blocks a layout change when a presentation references the template', async () => {
    use(mockDb({ presentations: [{ topic_id: 'holy-eucharist', pages: [{ template_id: 't1' }] }] }))
    const res = await PATCH(mockRequest({ id: 't1', layout: 'full-image' }))
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.error).toContain('holy-eucharist')
  })

  it('allows a layout change when no presentation references the template', async () => {
    use(mockDb({ presentations: [{ topic_id: 'holy-eucharist', pages: [{ template_id: 'other-template' }] }] }))
    const res = await PATCH(mockRequest({ id: 't1', layout: 'full-image' }))
    expect(res.status).toBe(200)
  })

  it('does not scan presentations when layout is unchanged', async () => {
    use(mockDb({ presentations: [{ topic_id: 'holy-eucharist', pages: [{ template_id: 't1' }] }] }))
    const res = await PATCH(mockRequest({ id: 't1', layout: 'quote' }))
    expect(res.status).toBe(200)
  })

  it('allows renaming without touching layout at all', async () => {
    use(mockDb({ presentations: [{ topic_id: 'holy-eucharist', pages: [{ template_id: 't1' }] }] }))
    const res = await PATCH(mockRequest({ id: 't1', name: 'Renamed Quote' }))
    expect(res.status).toBe(200)
  })
})

describe('DELETE /api/admin/presentation_templates — in-use guard', () => {
  it('blocks deletion when a presentation references the template', async () => {
    use(mockDb({ presentations: [{ topic_id: 'holy-eucharist', pages: [{ template_id: 't1' }] }] }))
    const res = await DELETE({ nextUrl: { searchParams: new URLSearchParams({ id: 't1' }) } } as unknown as NextRequest)
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.error).toContain('holy-eucharist')
  })

  it('allows deletion when no presentation references the template', async () => {
    use(mockDb({ presentations: [] }))
    const res = await DELETE({ nextUrl: { searchParams: new URLSearchParams({ id: 't1' }) } } as unknown as NextRequest)
    expect(res.status).toBe(200)
  })
})
