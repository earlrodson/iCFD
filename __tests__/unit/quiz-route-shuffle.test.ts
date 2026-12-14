import { describe, it, expect, vi } from 'vitest'
import type { NextRequest } from 'next/server'

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn() }))

import { createAdminClient } from '@/lib/supabase/admin'
import { GET } from '@/app/api/quiz/route'

interface Row {
  id: number
  topic_id: string
  tier: string
  lang: string
  active: boolean
  path_slug: string | null
  question: string
  choices: string[]
  correct_index: number
}

function mockDb(rows: Row[], { updateShouldFail = false } = {}) {
  const updates: { id: number; choices: string[]; correct_index: number }[] = []
  function chain(filtered: Row[]) {
    return {
      eq: (col: string, val: unknown) => chain(filtered.filter((r) => (r as unknown as Record<string, unknown>)[col] === val)),
      is: (col: string, val: unknown) => chain(filtered.filter((r) => (r as unknown as Record<string, unknown>)[col] === val)),
      then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: filtered, error: null }).then(resolve),
    }
  }
  return {
    updates,
    db: {
      from: (table: string) => {
        if (table === 'quiz_settings') {
          return { select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { item_count: 100 }, error: null }) }) }) }
        }
        return {
          select: () => chain(rows),
          update: (patch: { choices: string[]; correct_index: number }) => ({
            eq: (_col: string, id: number) => {
              if (updateShouldFail) return Promise.resolve({ error: new Error('write failed') })
              updates.push({ id, ...patch })
              return Promise.resolve({ error: null })
            },
          }),
        }
      },
    },
  }
}

function mockRequest(query: Record<string, string>): NextRequest {
  const params = new URLSearchParams(query)
  return { nextUrl: { searchParams: params } } as unknown as NextRequest
}

const baseRow: Row = {
  id: 1,
  topic_id: 't',
  tier: 'beginner',
  lang: 'en',
  active: true,
  path_slug: null,
  question: 'Q?',
  choices: ['A', 'B', 'C', 'D'],
  correct_index: 0,
}

describe('GET /api/quiz — per-question choice reshuffle', () => {
  it('never leaks correct_index in the response', async () => {
    const { db } = mockDb([baseRow])
    vi.mocked(createAdminClient).mockReturnValue(db as unknown as ReturnType<typeof createAdminClient>)

    const res = await GET(mockRequest({ topicId: 't', tier: 'beginner' }))
    const body = await res.json()

    expect(body.questions[0]).not.toHaveProperty('correct_index')
    expect(body.questions[0].choices.sort()).toEqual(['A', 'B', 'C', 'D'])
  })

  it('persists the reshuffled choices/correct_index for just that question', async () => {
    const { db, updates } = mockDb([baseRow])
    vi.mocked(createAdminClient).mockReturnValue(db as unknown as ReturnType<typeof createAdminClient>)

    const res = await GET(mockRequest({ topicId: 't', tier: 'beginner' }))
    const body = await res.json()

    expect(updates).toHaveLength(1)
    expect(updates[0].id).toBe(1)
    // Whatever position the write moved the correct answer to must match what was displayed.
    expect(body.questions[0].choices[updates[0].correct_index]).toBe('A')
    expect(updates[0].choices.sort()).toEqual(['A', 'B', 'C', 'D'])
  })

  it('does not touch other questions\' choices when reshuffling one', async () => {
    const rowTwo: Row = { ...baseRow, id: 2, question: 'Q2?', choices: ['W', 'X', 'Y', 'Z'], correct_index: 2 }
    const { db, updates } = mockDb([baseRow, rowTwo])
    vi.mocked(createAdminClient).mockReturnValue(db as unknown as ReturnType<typeof createAdminClient>)

    const res = await GET(mockRequest({ topicId: 't', tier: 'beginner' }))
    const body = await res.json()

    const q1 = body.questions.find((q: { id: number }) => q.id === 1)
    const q2 = body.questions.find((q: { id: number }) => q.id === 2)
    expect(q1.choices.sort()).toEqual(['A', 'B', 'C', 'D'])
    expect(q2.choices.sort()).toEqual(['W', 'X', 'Y', 'Z'])
    expect(updates.find((u) => u.id === 1)!.choices.sort()).toEqual(['A', 'B', 'C', 'D'])
    expect(updates.find((u) => u.id === 2)!.choices.sort()).toEqual(['W', 'X', 'Y', 'Z'])
  })

  it('falls back to the original (still-correct) order when the write fails', async () => {
    const { db, updates } = mockDb([baseRow], { updateShouldFail: true })
    vi.mocked(createAdminClient).mockReturnValue(db as unknown as ReturnType<typeof createAdminClient>)

    const res = await GET(mockRequest({ topicId: 't', tier: 'beginner' }))
    const body = await res.json()

    expect(updates).toHaveLength(0)
    expect(body.questions[0].choices).toEqual(['A', 'B', 'C', 'D'])
  })
})
