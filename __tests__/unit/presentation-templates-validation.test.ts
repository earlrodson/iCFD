import { describe, it, expect } from 'vitest'
import { isContentComplete, isValidPages, isValidStyle, isValidTemplateShape, templatesInUse } from '@/lib/presentations/validate'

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

  it('rejects a page missing required content for its layout when templateLayouts is provided', () => {
    const layouts = new Map([['t1', 'quote' as const]])
    expect(isValidPages([{ template_id: 't1', content: {} }], undefined, layouts)).toBe(false)
    expect(isValidPages([{ template_id: 't1', content: { quote: 'Q' } }], undefined, layouts)).toBe(true)
  })

  it('does not enforce required content when templateLayouts is omitted (shape-only mode)', () => {
    expect(isValidPages([{ template_id: 't1', content: {} }])).toBe(true)
  })
})

describe('isContentComplete', () => {
  it('requires only heading for two-column, not bullets', () => {
    expect(isContentComplete('two-column', { heading: 'H', body: 'B' })).toBe(true)
    expect(isContentComplete('two-column', { body: 'B' })).toBe(false)
  })

  it('requires quote for quote layout', () => {
    expect(isContentComplete('quote', { quote: 'Q' })).toBe(true)
    expect(isContentComplete('quote', { attribution: 'A' })).toBe(false)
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

  it('rejects an invalid enum value for a known key', () => {
    expect(isValidStyle({ text_align: 'diagonal' })).toBe(false)
    expect(isValidStyle({ heading_font_size: 'huge' })).toBe(false)
    expect(isValidStyle({ font_family: 'comic-sans' })).toBe(false)
  })

  it('rejects a non-string color value', () => {
    expect(isValidStyle({ background_color: 123 })).toBe(false)
  })

  it('rejects a malformed padding/margin object', () => {
    expect(isValidStyle({ padding: 'not-an-object' })).toBe(false)
    expect(isValidStyle({ padding: { top: 1, right: 1 } })).toBe(false)
  })

  it('accepts a well-formed padding object', () => {
    expect(isValidStyle({ padding: { top: 1, right: 2, bottom: 3, left: 4 } })).toBe(true)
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
