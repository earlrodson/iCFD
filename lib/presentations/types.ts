export const LAYOUTS = ['title-only', 'title-bullets', 'title-body', 'two-column', 'full-image', 'quote'] as const
export type Layout = (typeof LAYOUTS)[number]

export const FONT_FAMILIES = ['sans', 'serif', 'mono'] as const
export type FontFamily = (typeof FONT_FAMILIES)[number]

export const TRANSITIONS = ['none', 'fade', 'slide', 'zoom'] as const
export type Transition = (typeof TRANSITIONS)[number]

export const FONT_SIZES = ['sm', 'md', 'lg', 'xl'] as const
export type FontSize = (typeof FONT_SIZES)[number]

export const TEXT_ALIGNS = ['left', 'center', 'right'] as const
export type TextAlign = (typeof TEXT_ALIGNS)[number]

export const BOX_SPACING_SIDES = ['top', 'right', 'bottom', 'left'] as const

export interface BoxSpacing {
  top: number
  right: number
  bottom: number
  left: number
}

export interface Style {
  background_color?: string
  text_color?: string
  heading_font_size?: FontSize
  body_font_size?: Exclude<FontSize, 'xl'>
  font_family?: FontFamily
  text_align?: TextAlign
  padding?: BoxSpacing
  margin?: BoxSpacing
}

export const STYLE_KEYS: (keyof Style)[] = [
  'background_color', 'text_color', 'heading_font_size', 'body_font_size',
  'font_family', 'text_align', 'padding', 'margin',
]

export interface PresentationTemplate {
  id: string
  name: string
  layout: Layout
  default_style: Style
  created_at: string
  updated_at: string
}

export interface PageContent {
  heading?: string
  bullets?: string[]
  body?: string
  image_url?: string
  quote?: string
  attribution?: string
}

export interface Page {
  template_id: string
  content: PageContent
  notes?: string
  style?: Style
  transition?: Transition
}

// Single source of truth for which PageContent fields a layout shows/requires — consumed by the
// admin editor (field visibility + required-content validation), the API's server-side validator
// (via REQUIRED_CONTENT_FIELDS + isContentComplete in lib/presentations/validate.ts), and
// SlideViewer's per-layout field gating, so none of them independently re-derive this mapping.
export const LAYOUT_FIELDS: Record<Layout, (keyof PageContent)[]> = {
  'title-only': ['heading'],
  'title-bullets': ['heading', 'bullets'],
  'title-body': ['heading', 'body'],
  'two-column': ['heading', 'bullets', 'body'],
  'full-image': ['heading', 'image_url'],
  quote: ['quote', 'attribution'],
}

// The subset of LAYOUT_FIELDS that must be non-empty for a page to be considered complete.
// 'two-column' only requires heading — bullets and body are each independently optional, so
// requiring 'bullets' unconditionally would reject a valid heading+body-only two-column page.
export const REQUIRED_CONTENT_FIELDS: Record<Layout, (keyof PageContent)[]> = {
  'title-only': ['heading'],
  'title-bullets': ['heading', 'bullets'],
  'title-body': ['heading', 'body'],
  'two-column': ['heading'],
  'full-image': ['image_url'],
  quote: ['quote'],
}

// The template id seeded by supabase/migrations/..._presentation_templates.sql ("Title + Bullets"),
// used as the default for backfilled rows and newly generated presentations.
export const DEFAULT_TEMPLATE_ID = '00000000-0000-4000-8000-000000000001'
