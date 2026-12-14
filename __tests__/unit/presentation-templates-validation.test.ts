import { describe, it, expect } from 'vitest'
import { blocksInUse, isContentComplete, isValidPages, isValidSectionRoot, isValidStyle, isValidTemplateShape, templatesInUse } from '@/lib/presentations/validate'
import { collectLeaves } from '@/lib/presentations/sections'
import type { BlockKind, SectionLeaf, SectionNode } from '@/lib/presentations/types'

function leaf(id: string, kind: BlockKind = 'text', required = false): SectionLeaf {
  return { id, blocks: [{ id, kind, required }] }
}

describe('isValidSectionRoot', () => {
  it('accepts a single unsplit leaf', () => {
    expect(isValidSectionRoot(leaf('section-1'))).toBe(true)
  })

  it('rejects a leaf with a malformed blocks array', () => {
    expect(isValidSectionRoot({ id: 'section-1', blocks: [{ id: 'section-1' }] } as unknown as SectionLeaf)).toBe(false)
  })

  it('rejects a leaf with an empty blocks array', () => {
    expect(isValidSectionRoot({ id: 'section-1', blocks: [] } as unknown as SectionLeaf)).toBe(false)
  })

  it('accepts a leaf with two stacked components', () => {
    const root = { id: 'section-1', blocks: [
      { id: 'b1', kind: 'text', required: true },
      { id: 'b2', kind: 'image', required: false },
    ] }
    expect(isValidSectionRoot(root)).toBe(true)
  })

  it('rejects duplicate block ids within the same leaf', () => {
    const root = { id: 'section-1', blocks: [
      { id: 'dup', kind: 'text', required: false },
      { id: 'dup', kind: 'image', required: false },
    ] }
    expect(isValidSectionRoot(root)).toBe(false)
  })

  it('accepts a 2-way split whose percentages sum to 100', () => {
    const root = { id: 'root', direction: 'row' as const, children: [
      { size: 50, node: leaf('left') },
      { size: 50, node: leaf('right') },
    ] }
    expect(isValidSectionRoot(root)).toBe(true)
  })

  it('rejects a split whose percentages do not sum to 100', () => {
    const root = { id: 'root', direction: 'row' as const, children: [
      { size: 25, node: leaf('left') },
      { size: 25, node: leaf('right') },
    ] }
    expect(isValidSectionRoot(root)).toBe(false)
  })

  it('rejects a non-integer or out-of-range percentage', () => {
    const fractional = { id: 'root', direction: 'row' as const, children: [
      { size: 50.5, node: leaf('left') },
      { size: 49.5, node: leaf('right') },
    ] }
    expect(isValidSectionRoot(fractional)).toBe(false)
    const outOfRange = { id: 'root', direction: 'row' as const, children: [
      { size: 0, node: leaf('left') },
      { size: 100, node: leaf('right') },
    ] }
    expect(isValidSectionRoot(outOfRange)).toBe(false)
  })

  it('rejects a split with only one child', () => {
    const root = { id: 'root', direction: 'row' as const, children: [{ size: 100, node: leaf('only') }] }
    expect(isValidSectionRoot(root)).toBe(false)
  })

  it('rejects duplicate leaf ids across the tree', () => {
    const root = { id: 'root', direction: 'row' as const, children: [
      { size: 50, node: leaf('dup') },
      { size: 50, node: leaf('dup') },
    ] }
    expect(isValidSectionRoot(root)).toBe(false)
  })

  it('rejects a tree deeper than the max nesting depth', () => {
    // depth: root(1) -> split(2) -> split(3) -> split(4) exceeds MAX_SECTION_DEPTH=3
    const deep: SectionNode = {
      id: 'root', direction: 'column', children: [
        { size: 50, node: {
          id: 'a', direction: 'column', children: [
            { size: 50, node: {
              id: 'a-a', direction: 'column', children: [
                { size: 50, node: leaf('a-a-a') },
                { size: 50, node: leaf('a-a-b') },
              ],
            } },
            { size: 50, node: leaf('a-b') },
          ],
        } },
        { size: 50, node: leaf('b') },
      ],
    }
    expect(isValidSectionRoot(deep)).toBe(false)
  })
})

describe('isValidTemplateShape', () => {
  it('requires a non-empty name and a valid tree', () => {
    expect(isValidTemplateShape({ name: 'Quote', root: leaf('section-1') })).toBe(true)
    expect(isValidTemplateShape({ name: '', root: leaf('section-1') })).toBe(false)
    expect(isValidTemplateShape({ name: 'Quote', root: { id: 'section-1' } })).toBe(false)
  })
})

describe('isContentComplete', () => {
  it('requires non-empty content only for blocks marked required', () => {
    const leavesById = collectLeaves(leaf('header', 'text', true))
    expect(isContentComplete(leavesById, {})).toBe(false)
    expect(isContentComplete(leavesById, { header: { blocks: { header: { content: { kind: 'text', value: '' } } } } })).toBe(false)
    expect(isContentComplete(leavesById, { header: { blocks: { header: { content: { kind: 'text', value: 'Hello' } } } } })).toBe(true)
  })

  it('treats a bullets block as complete only when some item is non-empty', () => {
    const leavesById = collectLeaves(leaf('body', 'bullets', true))
    expect(isContentComplete(leavesById, { body: { blocks: { body: { content: { kind: 'bullets', items: ['', '  '] } } } } })).toBe(false)
    expect(isContentComplete(leavesById, { body: { blocks: { body: { content: { kind: 'bullets', items: ['', 'ok'] } } } } })).toBe(true)
  })
})

describe('isValidPages', () => {
  const leavesById = collectLeaves(leaf('header', 'text', true))

  it('rejects an empty array', () => {
    expect(isValidPages([])).toBe(false)
  })

  it('rejects a non-array', () => {
    expect(isValidPages({ not: 'an array' })).toBe(false)
  })

  it('accepts a minimal valid page in shape-only mode', () => {
    expect(isValidPages([{ template_id: 't1', leaves: { header: { blocks: { header: { content: { kind: 'text', value: 'Hi' } } } } } }])).toBe(true)
  })

  it('rejects a page with no template_id', () => {
    expect(isValidPages([{ leaves: {} }])).toBe(false)
  })

  it('rejects leaves that is not an object', () => {
    expect(isValidPages([{ template_id: 't1', leaves: 'nope' }])).toBe(false)
  })

  it('rejects leaves that is an array (typeof [] === "object" trap)', () => {
    expect(isValidPages([{ template_id: 't1', leaves: [] }])).toBe(false)
  })

  it('rejects a leaf entry whose blocks is not an object', () => {
    expect(isValidPages([{ template_id: 't1', leaves: { header: { blocks: 'nope' } } }])).toBe(false)
    expect(isValidPages([{ template_id: 't1', leaves: { header: { blocks: [] } } }])).toBe(false)
  })

  it('rejects bullets content whose items is not an array of strings', () => {
    expect(isValidPages([{ template_id: 't1', leaves: { body: { blocks: { body: { content: { kind: 'bullets', items: 'nope' } } } } } }])).toBe(false)
    expect(isValidPages([{ template_id: 't1', leaves: { body: { blocks: { body: { content: { kind: 'bullets', items: [1, 2] } } } } } }])).toBe(false)
  })

  it('checks template_id against knownTemplateIds when provided', () => {
    const known = new Set(['t1'])
    expect(isValidPages([{ template_id: 't1', leaves: {} }], known)).toBe(true)
    expect(isValidPages([{ template_id: 'unknown', leaves: {} }], known)).toBe(false)
  })

  it('rejects a block id not present in the template when templateLeavesById is provided', () => {
    const map = new Map([['t1', leavesById]])
    expect(isValidPages([{ template_id: 't1', leaves: { header: { blocks: { ghost: { content: { kind: 'text', value: 'x' } } } } } }], undefined, map)).toBe(false)
  })

  it('rejects content whose kind does not match the block\'s declared kind', () => {
    const map = new Map([['t1', leavesById]])
    expect(isValidPages([{ template_id: 't1', leaves: { header: { blocks: { header: { content: { kind: 'bullets', items: ['x'] } } } } } }], undefined, map)).toBe(false)
  })

  it('rejects a page missing required content for its template when templateLeavesById is provided', () => {
    const map = new Map([['t1', leavesById]])
    expect(isValidPages([{ template_id: 't1', leaves: {} }], undefined, map)).toBe(false)
    expect(isValidPages([{ template_id: 't1', leaves: { header: { blocks: { header: { content: { kind: 'text', value: 'Hi' } } } } } }], undefined, map)).toBe(true)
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
  })

  it('accepts a numeric px font size within range', () => {
    expect(isValidStyle({ font_size_px: 48 })).toBe(true)
  })

  it('rejects a non-numeric or out-of-range font size', () => {
    expect(isValidStyle({ font_size_px: 'lg' })).toBe(false)
    expect(isValidStyle({ font_size_px: 4 })).toBe(false)
    expect(isValidStyle({ font_size_px: 500 })).toBe(false)
  })

  it('rejects a malformed padding object', () => {
    expect(isValidStyle({ padding: 'not-an-object' })).toBe(false)
    expect(isValidStyle({ padding: { top: 1, right: 1 } })).toBe(false)
  })

  it('accepts a well-formed padding object', () => {
    expect(isValidStyle({ padding: { top: 1, right: 2, bottom: 3, left: 4 } })).toBe(true)
  })
})

describe('templatesInUse / blocksInUse', () => {
  const presentations = [
    { topic_id: 'a', pages: [{ template_id: 't1', leaves: { header: { blocks: { header: { content: { kind: 'text' as const, value: 'x' } } } } } }] },
    { topic_id: 'b', pages: [{ template_id: 't2', leaves: {} }] },
    { topic_id: 'c', pages: [{ template_id: 't1', leaves: { footer: { blocks: { footer: { content: { kind: 'text' as const, value: 'y' } } } } } }] },
  ]

  it('templatesInUse returns topic_ids whose pages reference the given template', () => {
    expect(templatesInUse(presentations, 't1')).toEqual(['a', 'c'])
    expect(templatesInUse(presentations, 't2')).toEqual(['b'])
    expect(templatesInUse(presentations, 't3')).toEqual([])
  })

  it('blocksInUse only flags presentations using one of the given (leafId, blockId) blocks', () => {
    expect(blocksInUse(presentations, 't1', [{ leafId: 'header', blockId: 'header' }])).toEqual(['a'])
    expect(blocksInUse(presentations, 't1', [{ leafId: 'footer', blockId: 'footer' }])).toEqual(['c'])
    expect(blocksInUse(presentations, 't1', [{ leafId: 'header', blockId: 'header' }, { leafId: 'footer', blockId: 'footer' }])).toEqual(['a', 'c'])
    expect(blocksInUse(presentations, 't1', [{ leafId: 'unused', blockId: 'unused' }])).toEqual([])
  })
})
