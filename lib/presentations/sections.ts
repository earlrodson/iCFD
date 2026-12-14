import {
  MAX_SECTION_DEPTH, isSectionLeaf,
  type Block, type BlockKind, type SectionLeaf, type SectionNode, type SectionSplit, type SplitDirection,
} from './types'

function newBlockId(leafId: string): string {
  return `${leafId}-block-${Math.random().toString(36).slice(2, 8)}`
}

export function defaultBlock(id: string, kind: BlockKind = 'text'): Block {
  return { id, kind, required: false }
}

// A leaf's first block takes the leaf's own id — simple and predictable for the common
// single-block case (most sections), and matches what the migration from the old single-`kind`
// leaf shape produced.
export function defaultLeaf(id: string, kind: BlockKind = 'text'): SectionLeaf {
  return { id, blocks: [defaultBlock(id, kind)] }
}

// Returns the first leaf found via a pre-order walk — used when merging a split back into a
// single leaf (plan: "keeps the first child's leaf, drops the rest").
export function firstLeaf(node: SectionNode): SectionLeaf {
  if (isSectionLeaf(node)) return node
  return firstLeaf(node.children[0].node)
}

export function treeDepth(node: SectionNode): number {
  if (isSectionLeaf(node)) return 1
  return 1 + Math.max(...node.children.map((c) => treeDepth(c.node)))
}

export function rootExceedsMaxDepth(root: SectionNode, maxDepth: number = MAX_SECTION_DEPTH): boolean {
  return treeDepth(root) > maxDepth
}

// A split's children are free-form percentages (not a preset set) — they must sum to exactly 100.
export function percentagesSumTo100(children: { size: number }[]): boolean {
  return children.reduce((sum, c) => sum + c.size, 0) === 100
}

// Walks the whole tree (leaves and split nodes only — not block ids, which live in their own
// per-leaf namespace since page content is addressed as `leaves[leafId].blocks[blockId]`, a
// nested key where a block id equaling its own leaf's id isn't a collision) collecting every id
// seen, so a caller can detect duplicates — collectLeaves() alone can't, since a Map silently
// overwrites same-id entries.
export function allNodeIds(root: SectionNode): string[] {
  const ids: string[] = []
  function walk(node: SectionNode) {
    ids.push(node.id)
    if (!isSectionLeaf(node)) node.children.forEach((c) => walk(c.node))
  }
  walk(root)
  return ids
}

export function hasDuplicateIds(root: SectionNode): boolean {
  const ids = allNodeIds(root)
  if (new Set(ids).size !== ids.length) return true
  // Block ids only need to be unique within their own leaf (siblings in the same blocks array).
  for (const leaf of collectLeaves(root).values()) {
    const blockIds = leaf.blocks.map((b) => b.id)
    if (new Set(blockIds).size !== blockIds.length) return true
  }
  return false
}

export function collectLeaves(root: SectionNode): Map<string, SectionLeaf> {
  const leaves = new Map<string, SectionLeaf>()
  function walk(node: SectionNode) {
    if (isSectionLeaf(node)) {
      leaves.set(node.id, node)
    } else {
      node.children.forEach((c) => walk(c.node))
    }
  }
  walk(root)
  return leaves
}

// Turns a single leaf into a split with `sizes.length` children, arranged in `direction`. The
// first child keeps the original leaf's blocks (kind/required/default_style) under its new id, so
// splitting a configured section doesn't silently blank it — the rest are fresh default leaves.
// `sizes` must sum to 100. Used by the template editor's "split" action and by addSection() when
// the root is still a single leaf.
export function splitLeaf(leaf: SectionLeaf, direction: SplitDirection, sizes: number[]): SectionNode {
  return {
    id: leaf.id,
    direction,
    children: sizes.map((size, i) => ({
      size,
      node: i === 0 ? { ...leaf, id: `${leaf.id}-${i}` } : defaultLeaf(`${leaf.id}-${i}`),
    })),
  }
}

// Collapses a split back into a single leaf, keeping the first child's leaf (recursively, if that
// child is itself a split) and dropping the rest. The merged leaf keeps the split's own id.
export function mergeToLeaf(node: SectionNode): SectionLeaf {
  if (isSectionLeaf(node)) return node
  const kept = firstLeaf(node.children[0].node)
  return { ...kept, id: node.id }
}

// Finds the split node that directly contains `childId` — used by editor actions that operate on
// the *parent* split (remove-this-section, resize), not the selected leaf itself.
export function findParentSplit(root: SectionNode, childId: string): SectionSplit | undefined {
  if (isSectionLeaf(root)) return undefined
  if (root.children.some((c) => c.node.id === childId)) return root
  for (const c of root.children) {
    const found = findParentSplit(c.node, childId)
    if (found) return found
  }
  return undefined
}

// Immutably replaces the node with id `targetId` anywhere in the tree (including the root itself)
// with `replacement`.
export function replaceNode(root: SectionNode, targetId: string, replacement: SectionNode): SectionNode {
  if (root.id === targetId) return replacement
  if (isSectionLeaf(root)) return root
  return { ...root, children: root.children.map((c) => ({ ...c, node: replaceNode(c.node, targetId, replacement) })) }
}

export function getNodeById(root: SectionNode, id: string): SectionNode | undefined {
  if (root.id === id) return root
  if (isSectionLeaf(root)) return undefined
  for (const c of root.children) {
    const found = getNodeById(c.node, id)
    if (found) return found
  }
  return undefined
}

// Redistributes `children` to sum to exactly 100, proportional to their current sizes (or
// equal shares if every size is currently 0, e.g. a freshly-added section). Rounds to whole
// percentages and folds any rounding remainder into the last child, so the sum is always exact.
function redistributeToFillSpace(children: { size: number; node: SectionNode }[]): { size: number; node: SectionNode }[] {
  const total = children.reduce((sum, c) => sum + c.size, 0)
  const shares = total > 0
    ? children.map((c) => Math.round((c.size / total) * 100))
    : children.map(() => Math.floor(100 / children.length))
  const remainder = 100 - shares.reduce((a, b) => a + b, 0)
  return children.map((c, i) => ({ ...c, size: shares[i] + (i === children.length - 1 ? remainder : 0) }))
}

export function applySplit(root: SectionNode, leafId: string, direction: SplitDirection, sizes: number[]): SectionNode {
  const leaf = collectLeaves(root).get(leafId)
  if (!leaf) return root
  return replaceNode(root, leafId, splitLeaf(leaf, direction, sizes))
}

export function applyMerge(root: SectionNode, splitId: string): SectionNode {
  const node = getNodeById(root, splitId)
  if (!node) return root
  return replaceNode(root, splitId, mergeToLeaf(node))
}

// Removes one direct child from the split that contains it, keeping its sibling(s) and
// redistributing their percentages back to sum to 100 — this is "remove this section" from the
// selected leaf's own perspective (as opposed to applyMerge, which always keeps the *first* child
// regardless of which one was selected). When exactly one sibling remains, the split collapses
// and that sibling takes over the split's own id/position — if the sibling is itself a nested
// split, it's promoted whole (not flattened via mergeToLeaf/firstLeaf), so removing one section
// never discards a different section's nested content.
export function removeChildFromSplit(root: SectionNode, parentSplitId: string, removeLeafId: string): SectionNode {
  const parent = getNodeById(root, parentSplitId)
  if (!parent || isSectionLeaf(parent)) return root
  const remaining = parent.children.filter((c) => c.node.id !== removeLeafId)
  if (remaining.length === parent.children.length) return root
  if (remaining.length === 1) {
    return replaceNode(root, parentSplitId, { ...remaining[0].node, id: parentSplitId })
  }
  return replaceNode(root, parentSplitId, { ...parent, children: redistributeToFillSpace(remaining) })
}

// Sets one child's percentage directly (manual numeric input in the editor) without touching its
// siblings — the admin is expected to keep the total at 100 themselves; the server/client
// validator (percentagesSumTo100) is what actually enforces it before saving.
export function setChildSize(root: SectionNode, parentSplitId: string, childId: string, size: number): SectionNode {
  const parent = getNodeById(root, parentSplitId)
  if (!parent || isSectionLeaf(parent)) return root
  const children = parent.children.map((c) => (c.node.id === childId ? { ...c, size } : c))
  return replaceNode(root, parentSplitId, { ...parent, children })
}

// Top-level "+ Add section" action: if the root is a single leaf, splits it into 2 equal
// sections (reusing splitLeaf); if the root is already a split, appends a new section and
// redistributes every child (old + new) to equal shares. Zeroing every child's size before
// calling redistributeToFillSpace forces its all-zero branch (true equal shares) — passing the
// existing (already-100%-summing) sizes straight through would hit its proportional branch
// instead, which just rescales the old children back to ~the same sizes and leaves the new one at 0%.
export function addSection(root: SectionNode): SectionNode {
  if (isSectionLeaf(root)) {
    return splitLeaf(root, 'column', [50, 50])
  }
  const newChild = { size: 0, node: defaultLeaf(`${root.id}-${root.children.length}`) }
  const children = [...root.children, newChild].map((c) => ({ ...c, size: 0 }))
  return { ...root, children: redistributeToFillSpace(children) }
}

// The id addSection() gives the blank leaf it creates — computed up front (rather than diffing
// collectLeaves() before/after) so callers that need to immediately target the new leaf (e.g. to
// set its block kind right after dropping a new component) get the right one. When root is still
// a single leaf, splitLeaf keeps the *original* content on child index 0, so the new blank leaf is
// index 1, not whichever id a before/after diff happens to turn up first.
export function newSectionLeafId(root: SectionNode): string {
  return isSectionLeaf(root) ? `${root.id}-1` : `${root.id}-${root.children.length}`
}

// Appends a new component (block) to an existing section, stacked below its current blocks —
// "a + icon inside the section" in the template editor. Scoped to text/image for new additions
// (ADDABLE_BLOCK_KINDS in types.ts), though any BlockKind is accepted here since bullets/quote
// blocks from before this feature still need to round-trip through the same tree operations.
export function addBlock(root: SectionNode, leafId: string, kind: BlockKind): SectionNode {
  const leaf = collectLeaves(root).get(leafId)
  if (!leaf) return root
  return replaceNode(root, leafId, { ...leaf, blocks: [...leaf.blocks, defaultBlock(newBlockId(leafId), kind)] })
}

// Removes one block from a section — a no-op if it would leave the section with zero blocks
// (a leaf always has at least one block; collapse the whole section instead via
// removeChildFromSplit/applyMerge if you want to remove it entirely).
export function removeBlock(root: SectionNode, leafId: string, blockId: string): SectionNode {
  const leaf = collectLeaves(root).get(leafId)
  if (!leaf || leaf.blocks.length <= 1) return root
  return replaceNode(root, leafId, { ...leaf, blocks: leaf.blocks.filter((b) => b.id !== blockId) })
}

export function updateBlockInLeaf(root: SectionNode, leafId: string, blockId: string, patch: Partial<Block>): SectionNode {
  const leaf = collectLeaves(root).get(leafId)
  if (!leaf) return root
  return replaceNode(root, leafId, {
    ...leaf,
    blocks: leaf.blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
  })
}

// (leafId, blockId) pairs whose block kind changed or was removed entirely between the old and
// new tree — used by the template PATCH in-use guard (a page's content for that block would
// become the wrong shape, or orphaned, if the change is allowed while a page still references it).
export function diffBlockKinds(oldRoot: SectionNode, newRoot: SectionNode): { leafId: string; blockId: string }[] {
  const oldLeaves = collectLeaves(oldRoot)
  const newLeaves = collectLeaves(newRoot)
  const changed: { leafId: string; blockId: string }[] = []
  for (const [leafId, oldLeaf] of oldLeaves) {
    const newLeaf = newLeaves.get(leafId)
    for (const oldBlock of oldLeaf.blocks) {
      const newBlock = newLeaf?.blocks.find((b) => b.id === oldBlock.id)
      if (!newBlock || newBlock.kind !== oldBlock.kind) changed.push({ leafId, blockId: oldBlock.id })
    }
  }
  return changed
}
