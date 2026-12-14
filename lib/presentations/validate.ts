import { collectLeaves, hasDuplicateIds, percentagesSumTo100 } from './sections'
import {
  BLOCK_KINDS, BOX_SPACING_SIDES, FONT_FAMILIES, MAX_FONT_SIZE_PX, MAX_SECTION_DEPTH,
  MIN_FONT_SIZE_PX, SPLIT_DIRECTIONS, STYLE_KEYS, TEXT_ALIGNS, TRANSITIONS,
  type BlockKind, type LeafContent, type Page, type SectionLeaf, type SectionNode, type Style,
} from './types'

function isValidFontSizePx(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= MIN_FONT_SIZE_PX && value <= MAX_FONT_SIZE_PX
}

function isValidBoxSpacing(box: unknown): boolean {
  if (typeof box !== 'object' || box === null) return false
  const b = box as Record<string, unknown>
  return BOX_SPACING_SIDES.every((side) => typeof b[side] === 'number' && Number.isFinite(b[side]))
}

export function isValidStyle(style: unknown): style is Style {
  if (typeof style !== 'object' || style === null) return false
  const s = style as Record<string, unknown>
  for (const key of Object.keys(s)) {
    if (!(STYLE_KEYS as string[]).includes(key)) return false
  }
  if (s.background_color !== undefined && typeof s.background_color !== 'string') return false
  if (s.text_color !== undefined && typeof s.text_color !== 'string') return false
  if (s.font_size_px !== undefined && !isValidFontSizePx(s.font_size_px)) return false
  if (s.font_family !== undefined && !(FONT_FAMILIES as readonly string[]).includes(s.font_family as string)) return false
  if (s.text_align !== undefined && !(TEXT_ALIGNS as readonly string[]).includes(s.text_align as string)) return false
  if (s.padding !== undefined && !isValidBoxSpacing(s.padding)) return false
  if (s.margin !== undefined && !isValidBoxSpacing(s.margin)) return false
  return true
}

function isValidBlock(block: unknown): boolean {
  if (typeof block !== 'object' || block === null) return false
  const b = block as Record<string, unknown>
  if (typeof b.id !== 'string' || !b.id.trim()) return false
  if (!(BLOCK_KINDS as readonly string[]).includes(b.kind as string)) return false
  if (typeof b.required !== 'boolean') return false
  if (b.default_style !== undefined && !isValidStyle(b.default_style)) return false
  return true
}

// Recursive, depth-bounded — rejects before recursing further once `depth` exceeds
// MAX_SECTION_DEPTH, so malformed/adversarial input can't force unbounded recursion.
function isValidSectionNode(node: unknown, depth: number): node is SectionNode {
  if (depth > MAX_SECTION_DEPTH) return false
  if (typeof node !== 'object' || node === null) return false
  const n = node as Record<string, unknown>
  if (typeof n.id !== 'string' || !n.id.trim()) return false

  if ('blocks' in n) {
    return Array.isArray(n.blocks) && n.blocks.length >= 1 && n.blocks.every(isValidBlock)
  }

  if (!(SPLIT_DIRECTIONS as readonly string[]).includes(n.direction as string)) return false
  if (!Array.isArray(n.children) || n.children.length < 2) return false
  const children = n.children as { size?: unknown; node?: unknown }[]
  for (const child of children) {
    if (typeof child.size !== 'number' || !Number.isInteger(child.size) || child.size <= 0 || child.size > 100) return false
    if (!isValidSectionNode(child.node, depth + 1)) return false
  }
  if (!percentagesSumTo100(children as { size: number }[])) return false
  return true
}

export function isValidSectionRoot(root: unknown): root is SectionNode {
  if (!isValidSectionNode(root, 1)) return false
  return !hasDuplicateIds(root as SectionNode)
}

export function isValidTemplateShape(body: unknown): body is { name: string; root: SectionNode } {
  if (typeof body !== 'object' || body === null) return false
  const b = body as { name?: unknown; root?: unknown }
  if (typeof b.name !== 'string' || !b.name.trim()) return false
  if (!isValidSectionRoot(b.root)) return false
  return true
}

function isValidLeafContent(expectedKind: BlockKind, content: unknown): content is LeafContent {
  if (typeof content !== 'object' || content === null || Array.isArray(content)) return false
  const c = content as Record<string, unknown>
  if (c.kind !== expectedKind) return false
  switch (expectedKind) {
    case 'text':
      return typeof c.value === 'string'
    case 'bullets':
      return Array.isArray(c.items) && c.items.every((v) => typeof v === 'string')
    case 'image':
    case 'video':
    case 'audio':
      return typeof c.url === 'string'
    case 'quote':
      return typeof c.text === 'string' && (c.attribution === undefined || typeof c.attribution === 'string')
    default:
      return false
  }
}

function isLeafContentEmpty(content: LeafContent): boolean {
  switch (content.kind) {
    case 'text': return !content.value.trim()
    case 'bullets': return !content.items.some((v) => v.trim())
    case 'image': case 'video': case 'audio': return !content.url.trim()
    case 'quote': return !content.text.trim()
  }
}

// Every `required` block must have non-empty content for the page to be considered complete.
// Shared by the admin UI (immediate feedback) and the server validator below, so this definition
// is defined once instead of drifting between the two (see docs/specifications/
// presentation-modular-section-templates.md gap #2 — this must be callable server-side from day one).
export function isContentComplete(leavesById: Map<string, SectionLeaf>, pageLeaves: Page['leaves']): boolean {
  for (const [leafId, leaf] of leavesById) {
    for (const block of leaf.blocks) {
      if (!block.required) continue
      const entry = pageLeaves[leafId]?.blocks?.[block.id]
      if (!entry || !isValidLeafContent(block.kind, entry.content) || isLeafContentEmpty(entry.content)) return false
    }
  }
  return true
}

function isValidPage(page: unknown, leavesById?: Map<string, SectionLeaf>): page is Page {
  if (typeof page !== 'object' || page === null) return false
  const p = page as Partial<Page>

  // Exactly one of template_id/root — a page either fills an existing template's structure, or
  // carries its own inline tree (authored directly, promotable to a template later via "Save as
  // template"), never both and never neither.
  const hasTemplateId = p.template_id !== undefined
  const hasRoot = p.root !== undefined
  if (hasTemplateId === hasRoot) return false
  if (hasTemplateId && (typeof p.template_id !== 'string' || !p.template_id.trim())) return false
  if (hasRoot && !isValidSectionRoot(p.root)) return false

  if (typeof p.leaves !== 'object' || p.leaves === null || Array.isArray(p.leaves)) return false

  for (const [leafId, leafEntry] of Object.entries(p.leaves)) {
    if (typeof leafEntry !== 'object' || leafEntry === null) return false
    const le = leafEntry as { blocks?: unknown }
    if (typeof le.blocks !== 'object' || le.blocks === null || Array.isArray(le.blocks)) return false

    const leaf = leavesById?.get(leafId)
    for (const [blockId, blockEntry] of Object.entries(le.blocks)) {
      if (typeof blockEntry !== 'object' || blockEntry === null) return false
      const be = blockEntry as { content?: unknown; style?: unknown }
      if (leavesById) {
        const block = leaf?.blocks.find((b) => b.id === blockId)
        if (!block || !isValidLeafContent(block.kind, be.content)) return false
      } else {
        // Shape-only mode: content must at least be valid for whatever kind it declares.
        const kind = (be.content as { kind?: unknown })?.kind
        if (typeof kind !== 'string' || !(BLOCK_KINDS as readonly string[]).includes(kind) || !isValidLeafContent(kind as BlockKind, be.content)) return false
      }
      if (be.style !== undefined && !isValidStyle(be.style)) return false
    }
  }

  if (p.transition !== undefined && !(TRANSITIONS as readonly string[]).includes(p.transition)) return false
  if (p.notes !== undefined && typeof p.notes !== 'string') return false
  return true
}

// Shape-only validation — does not check template_id exists in presentation_templates
// (callers that have DB access should also verify referenced ids, e.g. via knownTemplateIds).
// When templateLeavesById is provided, also enforces isContentComplete() per page's template.
// A page with its own inline `root` (no template_id) always resolves its leaves from that root
// directly — no DB lookup needed, so those pages are validated strictly regardless of whether
// templateLeavesById was supplied (there's no "shape-only" excuse when the tree is self-contained).
export function isValidPages(
  pages: unknown,
  knownTemplateIds?: Set<string>,
  templateLeavesById?: Map<string, Map<string, SectionLeaf>>,
): pages is Page[] {
  if (!Array.isArray(pages) || pages.length === 0) return false
  return pages.every((page) => {
    const p = page as Partial<Page>
    let leavesById: Map<string, SectionLeaf> | undefined
    let enforceComplete = Boolean(templateLeavesById)

    if (p.template_id !== undefined) {
      if (knownTemplateIds && !knownTemplateIds.has(p.template_id)) return false
      leavesById = templateLeavesById?.get(p.template_id)
      if (templateLeavesById && !leavesById) return false
    } else if (isValidSectionRoot(p.root)) {
      leavesById = collectLeaves(p.root)
      enforceComplete = true
    }

    if (!isValidPage(page, leavesById)) return false
    if (enforceComplete) {
      if (!leavesById || !isContentComplete(leavesById, (page as Page).leaves)) return false
    }
    return true
  })
}

export function templatesInUse(presentations: { topic_id: string; pages: Page[] }[], templateId: string): string[] {
  return presentations
    .filter((p) => (p.pages ?? []).some((page) => page.template_id === templateId))
    .map((p) => p.topic_id)
}

// Narrower than templatesInUse: only flags presentations whose pages reference this template AND
// use one of the given (leafId, blockId) blocks — used by the PATCH guard when a block's `kind`
// changes/is removed, so unrelated blocks on the same template don't block the change.
export function blocksInUse(
  presentations: { topic_id: string; pages: Page[] }[],
  templateId: string,
  refs: { leafId: string; blockId: string }[],
): string[] {
  return presentations
    .filter((p) => (p.pages ?? []).some((page) =>
      page.template_id === templateId && refs.some(({ leafId, blockId }) => Boolean(page.leaves?.[leafId]?.blocks?.[blockId])),
    ))
    .map((p) => p.topic_id)
}
