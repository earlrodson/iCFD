import { describe, it, expect } from 'vitest'
import {
  addBlock, addSection, allNodeIds, applyMerge, applySplit, collectLeaves, defaultLeaf, diffBlockKinds,
  findParentSplit, getNodeById, hasDuplicateIds, newSectionLeafId, removeBlock, removeChildFromSplit, replaceNode,
  rootExceedsMaxDepth, setChildSize, treeDepth, updateBlockInLeaf,
} from '@/lib/presentations/sections'
import type { BlockKind, SectionLeaf, SectionNode } from '@/lib/presentations/types'

function leaf(id: string, kind: BlockKind = 'text'): SectionLeaf {
  return defaultLeaf(id, kind)
}

describe('collectLeaves / allNodeIds / hasDuplicateIds', () => {
  it('a single leaf root is its own one-entry leaf map', () => {
    const leaves = collectLeaves(leaf('section-1'))
    expect([...leaves.keys()]).toEqual(['section-1'])
  })

  it('detects duplicate ids a Map-based collector would silently hide', () => {
    const root: SectionNode = {
      id: 'root', direction: 'column', children: [
        { size: 50, node: leaf('a') },
        { size: 50, node: leaf('a') },
      ],
    }
    expect(hasDuplicateIds(root)).toBe(true)
    expect(collectLeaves(root).size).toBe(1) // confirms the Map alone can't detect this
  })

  it('allNodeIds includes split and leaf ids, but not block ids (separate per-leaf namespace)', () => {
    const root = applySplit(leaf('section-1'), 'section-1', 'row', [50, 50])
    const ids = allNodeIds(root)
    expect(ids).toContain('section-1')
    expect(ids.length).toBe(3) // split + 2 leaf children
  })

  it('a leaf id equaling its own single block id is not a duplicate', () => {
    // defaultLeaf() deliberately gives the first block the same id as its leaf — this is fine
    // since page content is addressed leaves[leafId].blocks[blockId], a nested (not flat) key.
    expect(hasDuplicateIds(leaf('section-1'))).toBe(false)
  })
})

describe('splitting, merging, removing, resizing', () => {
  it('applySplit turns a leaf into a split with the given sizes, keeping the leaf id as the split id', () => {
    const root = applySplit(leaf('section-1'), 'section-1', 'row', [25, 75])
    expect('children' in root).toBe(true)
    if ('children' in root) {
      expect(root.direction).toBe('row')
      expect(root.children.map((c) => c.size)).toEqual([25, 75])
    }
  })

  it('applySplit preserves the original leaf\'s blocks on the first child instead of blanking it', () => {
    const configured: SectionLeaf = {
      id: 'section-1',
      blocks: [{ id: 'section-1', kind: 'image', required: true, default_style: { text_color: '#fff' } }],
    }
    const root = applySplit(configured, 'section-1', 'column', [50, 50])
    expect('children' in root).toBe(true)
    if ('children' in root) {
      const [first, second] = root.children.map((c) => c.node)
      expect(first.id).toBe('section-1-0')
      expect('blocks' in first && first.blocks).toEqual(configured.blocks)
      expect('blocks' in second && second.blocks[0].kind).toBe('text')
    }
  })

  it('findParentSplit finds the split containing a child leaf, not the leaf itself', () => {
    const root = applySplit(leaf('section-1'), 'section-1', 'row', [50, 50])
    const childId = 'children' in root ? root.children[0].node.id : ''
    expect(findParentSplit(root, childId)?.id).toBe('section-1')
    expect(findParentSplit(root, 'section-1')).toBeUndefined()
  })

  it('applyMerge collapses a split back into a single leaf keeping the split id', () => {
    const split = applySplit(leaf('section-1'), 'section-1', 'row', [50, 50])
    const merged = applyMerge(split, 'section-1')
    expect('blocks' in merged).toBe(true)
    expect(collectLeaves(merged).size).toBe(1)
  })

  it('removeChildFromSplit drops the selected child and collapses when one sibling remains', () => {
    const split = applySplit(leaf('section-1'), 'section-1', 'row', [50, 50])
    const rightId = 'children' in split ? split.children[1].node.id : ''
    const removed = removeChildFromSplit(split, 'section-1', rightId)
    expect(collectLeaves(removed).size).toBe(1)
    expect(getNodeById(removed, 'section-1')).toBeDefined()
  })

  it('removeChildFromSplit promotes a nested split whole, without discarding its other leaf', () => {
    // root: [left] | [right-top / right-bottom] (right is itself a 2-way split)
    const nested: SectionNode = {
      id: 'root', direction: 'row', children: [
        { size: 50, node: leaf('left') },
        { size: 50, node: {
          id: 'right', direction: 'column', children: [
            { size: 50, node: leaf('right-top') },
            { size: 50, node: leaf('right-bottom') },
          ],
        } },
      ],
    }
    const removed = removeChildFromSplit(nested, 'root', 'left')
    // Both nested leaves must survive — collapsing must not flatten down to just one of them.
    expect([...collectLeaves(removed).keys()].sort()).toEqual(['right-bottom', 'right-top'])
    expect(getNodeById(removed, 'root')).toBeDefined()
  })

  it('removeChildFromSplit redistributes remaining siblings to sum to 100 when more than one remains', () => {
    const root: SectionNode = {
      id: 'root', direction: 'column', children: [
        { size: 50, node: leaf('a') },
        { size: 25, node: leaf('b') },
        { size: 25, node: leaf('c') },
      ],
    }
    const removed = removeChildFromSplit(root, 'root', 'a')
    expect('children' in removed).toBe(true)
    if ('children' in removed) {
      const total = removed.children.reduce((sum, c) => sum + c.size, 0)
      expect(total).toBe(100)
      expect(removed.children).toHaveLength(2)
    }
  })

  it('setChildSize edits one child in place without touching its siblings', () => {
    const split = applySplit(leaf('section-1'), 'section-1', 'row', [50, 50])
    const leftId = 'children' in split ? split.children[0].node.id : ''
    const resized = setChildSize(split, 'section-1', leftId, 30)
    expect('children' in resized).toBe(true)
    if ('children' in resized) {
      expect(resized.children[0].size).toBe(30)
      expect(resized.children[1].size).toBe(50) // untouched — admin must manually keep total at 100
    }
  })

  it('replaceNode is immutable — the original tree is untouched', () => {
    const root = leaf('section-1')
    const next = replaceNode(root, 'section-1', leaf('section-1', 'image'))
    expect((root as SectionLeaf).blocks[0].kind).toBe('text')
    expect((next as SectionLeaf).blocks[0].kind).toBe('image')
  })
})

describe('blocks: addBlock / removeBlock / updateBlockInLeaf', () => {
  it('addBlock appends a new component to a section, keeping the existing one', () => {
    const root = addBlock(leaf('section-1'), 'section-1', 'image')
    const section = collectLeaves(root).get('section-1')!
    expect(section.blocks).toHaveLength(2)
    expect(section.blocks[0].kind).toBe('text')
    expect(section.blocks[1].kind).toBe('image')
  })

  it('removeBlock drops one block, keeping the rest', () => {
    const withTwo = addBlock(leaf('section-1'), 'section-1', 'image')
    const secondId = collectLeaves(withTwo).get('section-1')!.blocks[1].id
    const removed = removeBlock(withTwo, 'section-1', secondId)
    expect(collectLeaves(removed).get('section-1')!.blocks).toHaveLength(1)
  })

  it('removeBlock is a no-op when it would leave the section with zero blocks', () => {
    const root = leaf('section-1')
    const onlyBlockId = root.blocks[0].id
    const result = removeBlock(root, 'section-1', onlyBlockId)
    expect(collectLeaves(result).get('section-1')!.blocks).toHaveLength(1)
  })

  it('updateBlockInLeaf patches one block without touching its siblings', () => {
    const withTwo = addBlock(leaf('section-1'), 'section-1', 'image')
    const [first, second] = collectLeaves(withTwo).get('section-1')!.blocks
    const updated = updateBlockInLeaf(withTwo, 'section-1', first.id, { required: true })
    const section = collectLeaves(updated).get('section-1')!
    expect(section.blocks.find((b) => b.id === first.id)?.required).toBe(true)
    expect(section.blocks.find((b) => b.id === second.id)?.required).toBe(false)
  })
})

describe('addSection', () => {
  it('splits a single-leaf root into two equal sections', () => {
    const root = addSection(leaf('section-1'))
    expect('children' in root).toBe(true)
    if ('children' in root) {
      expect(root.children.map((c) => c.size)).toEqual([50, 50])
    }
  })

  it('preserves a single configured leaf\'s blocks when "Add section" splits it', () => {
    const configured: SectionLeaf = {
      id: 'section-1',
      blocks: [{ id: 'section-1', kind: 'bullets', required: true }],
    }
    const root = addSection(configured)
    expect('children' in root).toBe(true)
    if ('children' in root) {
      const first = root.children[0].node
      expect('blocks' in first && first.blocks).toEqual(configured.blocks)
    }
  })

  it('newSectionLeafId predicts the blank leaf addSection creates for a single-leaf root', () => {
    const configured: SectionLeaf = {
      id: 'section-1',
      blocks: [{ id: 'section-1', kind: 'bullets', required: true }],
    }
    expect(newSectionLeafId(configured)).toBe('section-1-1')
    const root = addSection(configured)
    expect(collectLeaves(root).has(newSectionLeafId(configured))).toBe(true)
  })

  it('newSectionLeafId predicts the new child appended to an existing split', () => {
    const split = applySplit(leaf('section-1'), 'section-1', 'column', [50, 50])
    expect(newSectionLeafId(split)).toBe('section-1-2')
    const withThird = addSection(split)
    expect(collectLeaves(withThird).has(newSectionLeafId(split))).toBe(true)
  })

  it('appends a new section to an existing split, redistributing all children equally', () => {
    const split = applySplit(leaf('section-1'), 'section-1', 'column', [50, 50])
    const withThird = addSection(split)
    expect('children' in withThird).toBe(true)
    if ('children' in withThird) {
      expect(withThird.children).toHaveLength(3)
      const total = withThird.children.reduce((sum, c) => sum + c.size, 0)
      expect(total).toBe(100)
      // Sum alone doesn't prove "equal" — a bug once left the new section at 0% while the
      // existing two stayed at 50/50 (which also sums to 100). Assert actual equality.
      const sizes = withThird.children.map((c) => c.size)
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1) // rounding remainder only
      expect(sizes.every((s) => s > 0)).toBe(true)
    }
  })
})

describe('treeDepth / rootExceedsMaxDepth', () => {
  it('a single leaf has depth 1', () => {
    expect(treeDepth(leaf('x'))).toBe(1)
  })

  it('one level of splitting does not exceed the max depth', () => {
    const root = applySplit(leaf('section-1'), 'section-1', 'row', [50, 50])
    expect(rootExceedsMaxDepth(root)).toBe(false)
  })

  it('nesting past MAX_SECTION_DEPTH is flagged', () => {
    let root = applySplit(leaf('section-1'), 'section-1', 'row', [50, 50])
    const firstChildId = 'children' in root ? root.children[0].node.id : ''
    root = applySplit(root, firstChildId, 'column', [50, 50])
    const nested = getNodeById(root, firstChildId)
    const grandchildId = nested && 'children' in nested ? nested.children[0].node.id : ''
    root = applySplit(root, grandchildId, 'row', [50, 50])
    expect(rootExceedsMaxDepth(root, 3)).toBe(true)
  })
})

describe('diffBlockKinds', () => {
  it('returns refs whose block kind changed', () => {
    const before = leaf('section-1')
    const blockId = before.blocks[0].id
    const after = updateBlockInLeaf(before, 'section-1', blockId, { kind: 'bullets' })
    expect(diffBlockKinds(before, after)).toEqual([{ leafId: 'section-1', blockId }])
  })

  it('returns refs for blocks removed entirely (e.g. merged away)', () => {
    const before = applySplit(leaf('section-1'), 'section-1', 'row', [50, 50])
    const after = applyMerge(before, 'section-1')
    const removedLeafId = [...collectLeaves(before).keys()].find((id) => !collectLeaves(after).has(id))!
    const removedBlockId = collectLeaves(before).get(removedLeafId)!.blocks[0].id
    expect(diffBlockKinds(before, after)).toContainEqual({ leafId: removedLeafId, blockId: removedBlockId })
  })

  it('returns an empty array when nothing changed', () => {
    const root = leaf('section-1')
    expect(diffBlockKinds(root, root)).toEqual([])
  })
})
