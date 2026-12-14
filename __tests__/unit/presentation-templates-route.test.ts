import { describe, it, expect, vi } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('@/lib/supabase/server', () => ({ createServerClient: vi.fn() }))

import { createServerClient } from '@/lib/supabase/server'
import { PATCH, DELETE } from '@/app/api/admin/presentation_templates/route'
import type { SectionNode } from '@/lib/presentations/types'

function twoSectionRoot(overrides: { header?: SectionNode } = {}): SectionNode {
  return {
    id: 'root', direction: 'column', children: [
      { size: 50, node: overrides.header ?? { id: 'header', blocks: [{ id: 'header', kind: 'quote', required: true }] } },
      { size: 50, node: { id: 'footer', blocks: [{ id: 'footer', kind: 'text', required: false }] } },
    ],
  }
}

const TEMPLATE_ROW = { id: 't1', name: 'Quote', root: twoSectionRoot() }

function mockDb({
  presentations, templateRow = TEMPLATE_ROW,
}: {
  presentations: { topic_id: string; pages: { template_id: string; leaves?: Record<string, unknown> }[] }[]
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

describe('PATCH /api/admin/presentation_templates — block-kind-change-in-use guard', () => {
  it('blocks a block kind change when a presentation uses that block', async () => {
    use(mockDb({ presentations: [{ topic_id: 'holy-eucharist', pages: [{ template_id: 't1', leaves: { header: { blocks: { header: {} } } } }] }] }))
    const newRoot = twoSectionRoot({ header: { id: 'header', blocks: [{ id: 'header', kind: 'text', required: true }] } })
    const res = await PATCH(mockRequest({ id: 't1', root: newRoot }))
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.error).toContain('holy-eucharist')
  })

  it('allows a block kind change when no presentation uses that block', async () => {
    use(mockDb({ presentations: [{ topic_id: 'holy-eucharist', pages: [{ template_id: 't1', leaves: { footer: { blocks: { footer: {} } } } }] }] }))
    const newRoot = twoSectionRoot({ header: { id: 'header', blocks: [{ id: 'header', kind: 'text', required: true }] } })
    const res = await PATCH(mockRequest({ id: 't1', root: newRoot }))
    expect(res.status).toBe(200)
  })

  it('does not scan presentations when no block kind changed', async () => {
    use(mockDb({ presentations: [{ topic_id: 'holy-eucharist', pages: [{ template_id: 't1', leaves: { header: { blocks: { header: {} } } } }] }] }))
    const res = await PATCH(mockRequest({ id: 't1', root: twoSectionRoot() }))
    expect(res.status).toBe(200)
  })

  it('allows renaming without touching the root at all', async () => {
    use(mockDb({ presentations: [{ topic_id: 'holy-eucharist', pages: [{ template_id: 't1', leaves: { header: { blocks: { header: {} } } } }] }] }))
    const res = await PATCH(mockRequest({ id: 't1', name: 'Renamed Quote' }))
    expect(res.status).toBe(200)
  })

  it('rejects an invalid root shape', async () => {
    use(mockDb({ presentations: [] }))
    const res = await PATCH(mockRequest({ id: 't1', root: { id: 'root' } }))
    expect(res.status).toBe(400)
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
