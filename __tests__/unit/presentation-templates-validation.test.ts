import { describe, it, expect } from 'vitest'
import { isValidPages, isValidStyle, isValidTemplateShape, templatesInUse } from '@/lib/presentations/validate'

describe('isValidPages', () => {
  const validPage = { template_id: 't1', content: { heading: 'H', bullets: ['a'] } }

  it('rejects an empty array', () => {
    expect(isValidPages([])).toBe(false)
  })

  it('rejects a non-array', () => {
    expect(isValidPages({ not: 'an array' })).toBe(false)
  })

  it('accepts a minimal valid page', () => {
    expect(isValidPages([validPage])).toBe(true)
  })

  it('rejects a page with no template_id', () => {
    expect(isValidPages([{ content: {} }])).toBe(false)
  })

  it('rejects a page with a non-object content', () => {
    expect(isValidPages([{ template_id: 't1', content: 'nope' }])).toBe(false)
  })

  it('rejects an array as content (typeof [] === "object" trap)', () => {
    expect(isValidPages([{ template_id: 't1', content: [] }])).toBe(false)
  })

  it('rejects content.bullets that is not an array of strings', () => {
    expect(isValidPages([{ template_id: 't1', content: { bullets: 'not an array' } }])).toBe(false)
    expect(isValidPages([{ template_id: 't1', content: { bullets: [1, 2] } }])).toBe(false)
  })

  it('rejects a non-string heading', () => {
    expect(isValidPages([{ template_id: 't1', content: { heading: 123 } }])).toBe(false)
  })

  it('accepts content with only some fields present', () => {
    expect(isValidPages([{ template_id: 't1', content: { quote: 'Q', attribution: 'A' } }])).toBe(true)
  })

  it('rejects an unknown transition value', () => {
    expect(isValidPages([{ ...validPage, transition: 'spin' }])).toBe(false)
  })

  it('accepts a known transition value', () => {
    expect(isValidPages([{ ...validPage, transition: 'fade' }])).toBe(true)
  })

  it('rejects a style with an unknown key', () => {
    expect(isValidPages([{ ...validPage, style: { not_a_style_key: true } }])).toBe(false)
  })

  it('checks template_id against knownTemplateIds when provided', () => {
    const known = new Set(['t1'])
    expect(isValidPages([validPage], known)).toBe(true)
    expect(isValidPages([{ ...validPage, template_id: 'unknown' }], known)).toBe(false)
  })
})

describe('isValidStyle', () => {
  it('accepts an empty object', () => {
    expect(isValidStyle({})).toBe(true)
  })

  it('accepts only allowlisted keys', () => {
    expect(isValidStyle({ background_color: '#fff', text_align: 'center' })).toBe(true)
    expect(isValidStyle({ evil_key: 1 })).toBe(false)
  })
})

describe('isValidTemplateShape', () => {
  it('requires a non-empty name and a known layout', () => {
    expect(isValidTemplateShape({ name: 'Quote', layout: 'quote' })).toBe(true)
    expect(isValidTemplateShape({ name: '', layout: 'quote' })).toBe(false)
    expect(isValidTemplateShape({ name: 'Quote', layout: 'not-a-layout' })).toBe(false)
  })

  it('rejects an invalid default_style', () => {
    expect(isValidTemplateShape({ name: 'Quote', layout: 'quote', default_style: { nope: 1 } })).toBe(false)
  })
})

describe('templatesInUse', () => {
  it('returns topic_ids whose pages reference the given template', () => {
    const presentations = [
      { topic_id: 'a', pages: [{ template_id: 't1', content: {} }] },
      { topic_id: 'b', pages: [{ template_id: 't2', content: {} }] },
      { topic_id: 'c', pages: [{ template_id: 't1', content: {} }, { template_id: 't2', content: {} }] },
    ]
    expect(templatesInUse(presentations, 't1')).toEqual(['a', 'c'])
    expect(templatesInUse(presentations, 't2')).toEqual(['b', 'c'])
    expect(templatesInUse(presentations, 't3')).toEqual([])
  })
})
