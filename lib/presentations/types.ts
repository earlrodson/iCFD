export const FONT_FAMILIES = ['sans', 'serif', 'mono'] as const
export type FontFamily = (typeof FONT_FAMILIES)[number]

export const TRANSITIONS = ['none', 'fade', 'slide', 'zoom'] as const
export type Transition = (typeof TRANSITIONS)[number]

export const TEXT_ALIGNS = ['left', 'center', 'right'] as const
export type TextAlign = (typeof TEXT_ALIGNS)[number]

export const BOX_SPACING_SIDES = ['top', 'right', 'bottom', 'left'] as const

export interface BoxSpacing {
  top: number
  right: number
  bottom: number
  left: number
}

export const MIN_FONT_SIZE_PX = 8
export const MAX_FONT_SIZE_PX = 200

export interface Style {
  background_color?: string
  text_color?: string
  font_size_px?: number                // numeric px, not a preset — applies to the leaf's
                                        // content regardless of kind (text/bullets/quote), no
                                        // separate heading/body split to pick the wrong one for
  font_family?: FontFamily
  text_align?: TextAlign
  padding?: BoxSpacing
  margin?: BoxSpacing
}

export const STYLE_KEYS: (keyof Style)[] = [
  'background_color', 'text_color', 'font_size_px',
  'font_family', 'text_align', 'padding', 'margin',
]

export const SPLIT_DIRECTIONS = ['row', 'column'] as const
export type SplitDirection = (typeof SPLIT_DIRECTIONS)[number]

// All kinds a block can render/edit as (covers pre-existing content) — ADDABLE_BLOCK_KINDS below
// is the subset offered in the component sidebar for adding a brand new component.
export const BLOCK_KINDS = ['text', 'bullets', 'image', 'video', 'audio', 'quote'] as const
export type BlockKind = (typeof BLOCK_KINDS)[number]
export const ADDABLE_BLOCK_KINDS = ['text', 'image', 'video', 'audio'] as const satisfies readonly BlockKind[]

// Section trees may nest at most this deep (the root counts as depth 1) — an unenforced depth
// cap would let an admin build a pathologically nested, slow-to-render layout.
export const MAX_SECTION_DEPTH = 3

export interface Block {
  id: string
  kind: BlockKind                // fixed at template-authoring time; pages fill matching content
  required: boolean              // server-enforced: isContentComplete() in validate.ts
  default_style?: Style
}

export interface SectionLeaf {
  id: string
  // A section is a container for one or more stacked components (e.g. a heading block plus an
  // image block in the same section) — added/removed via lib/presentations/sections.ts's
  // addBlock/removeBlock, never empty (a leaf always has at least one block).
  blocks: Block[]
}

export interface SectionSplit {
  id: string
  direction: SplitDirection
  // Free-form percentages (not a preset set) — a split's children must sum to exactly 100.
  // Reusing splitLeaf/addSection/removeChildFromSplit in lib/presentations/sections.ts keeps
  // this in sync rather than hand-balancing percentages at every call site.
  children: { size: number; node: SectionNode }[]
}

export type SectionNode = SectionLeaf | SectionSplit

export function isSectionLeaf(node: SectionNode): node is SectionLeaf {
  return 'blocks' in node
}

export interface PresentationTemplate {
  id: string
  name: string
  // A template is just one section tree — no fixed header/body/footer roles. A single leaf is a
  // one-section template; any split (direction 'column') stacks N sections, each independently
  // resizable by percentage, added/removed via lib/presentations/sections.ts's addSection /
  // removeChildFromSplit.
  root: SectionNode
  created_at: string
  updated_at: string
}

export type LeafContent =
  | { kind: 'text'; value: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'image'; url: string }
  | { kind: 'video'; url: string }
  | { kind: 'audio'; url: string }
  | { kind: 'quote'; text: string; attribution?: string }

export interface Page {
  // Omit template_id to author this page's own section tree directly in `root` instead of filling
  // an existing template's — exactly one of template_id/root is ever set, never both. A page can
  // be promoted to a reusable template later (POST its `root` as-is to presentation_templates;
  // the tree is pure structure, no content, so nothing needs stripping).
  template_id?: string
  root?: SectionNode
  // Keyed by leaf id, then by block id — a leaf with multiple blocks (e.g. text + image) gets
  // independent content/style per block.
  leaves: Record<string, { blocks: Record<string, { content: LeafContent; style?: Style }> }>
  notes?: string
  transition?: Transition
}

// The template id seeded by supabase/migrations/..._presentation_templates.sql ("Title + Bullets"),
// re-seeded as the fixed default for tools/generate-presentation.ts (2 sections: header=text,
// body=bullets) per the spec's decision to pin AI generation to known, stable leaf ids.
export const DEFAULT_TEMPLATE_ID = '00000000-0000-4000-8000-000000000001'
export const DEFAULT_TEMPLATE_HEADER_LEAF_ID = 'header'
export const DEFAULT_TEMPLATE_BODY_LEAF_ID = 'body'
