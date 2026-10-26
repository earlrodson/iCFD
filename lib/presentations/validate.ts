import {
  BOX_SPACING_SIDES, FONT_FAMILIES, FONT_SIZES, LAYOUTS, REQUIRED_CONTENT_FIELDS, STYLE_KEYS,
  TEXT_ALIGNS, TRANSITIONS, type Layout, type Page, type PageContent, type Style,
} from './types'

const STRING_CONTENT_FIELDS: (keyof PageContent)[] = ['heading', 'body', 'image_url', 'quote', 'attribution']

function isValidPageContent(content: unknown): content is PageContent {
  if (typeof content !== 'object' || content === null || Array.isArray(content)) return false
  const c = content as Record<string, unknown>
  for (const field of STRING_CONTENT_FIELDS) {
    if (c[field] !== undefined && typeof c[field] !== 'string') return false
  }
  if (c.bullets !== undefined && (!Array.isArray(c.bullets) || !c.bullets.every((b) => typeof b === 'string'))) return false
  return true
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
  if (s.heading_font_size !== undefined && !(FONT_SIZES as readonly string[]).includes(s.heading_font_size as string)) return false
  if (s.body_font_size !== undefined && !(FONT_SIZES as readonly string[]).filter((f) => f !== 'xl').includes(s.body_font_size as string)) return false
  if (s.font_family !== undefined && !(FONT_FAMILIES as readonly string[]).includes(s.font_family as string)) return false
  if (s.text_align !== undefined && !(TEXT_ALIGNS as readonly string[]).includes(s.text_align as string)) return false
  if (s.padding !== undefined && !isValidBoxSpacing(s.padding)) return false
  if (s.margin !== undefined && !isValidBoxSpacing(s.margin)) return false
  return true
}

export function isValidTemplateShape(body: unknown): body is { name: string; layout: string; default_style?: Style } {
  if (typeof body !== 'object' || body === null) return false
  const b = body as { name?: unknown; layout?: unknown; default_style?: unknown }
  if (typeof b.name !== 'string' || !b.name.trim()) return false
  if (typeof b.layout !== 'string' || !(LAYOUTS as readonly string[]).includes(b.layout)) return false
  if (b.default_style !== undefined && !isValidStyle(b.default_style)) return false
  return true
}

function isValidPage(page: unknown): page is Page {
  if (typeof page !== 'object' || page === null) return false
  const p = page as Partial<Page>
  if (typeof p.template_id !== 'string' || !p.template_id.trim()) return false
  if (!isValidPageContent(p.content)) return false
  if (p.style !== undefined && !isValidStyle(p.style)) return false
  if (p.transition !== undefined && !(TRANSITIONS as readonly string[]).includes(p.transition)) return false
  if (p.notes !== undefined && typeof p.notes !== 'string') return false
  return true
}

// Shared by the admin UI (immediate feedback) and the server validator below, so "is this page's
// content complete for its layout" is defined once instead of drifting between the two.
export function isContentComplete(layout: Layout, content: PageContent): boolean {
  return REQUIRED_CONTENT_FIELDS[layout].every((field) => {
    const value = content[field]
    return Array.isArray(value) ? value.some((v) => v.trim()) : Boolean(value?.trim())
  })
}

// Shape-only validation — does not check template_id exists in presentation_templates
// (callers that have DB access should also verify referenced ids, e.g. via knownTemplateIds).
// When templateLayouts is provided, also enforces REQUIRED_CONTENT_FIELDS per page's layout.
export function isValidPages(
  pages: unknown,
  knownTemplateIds?: Set<string>,
  templateLayouts?: Map<string, Layout>,
): pages is Page[] {
  if (!Array.isArray(pages) || pages.length === 0) return false
  return pages.every((page) => {
    if (!isValidPage(page)) return false
    if (knownTemplateIds && !knownTemplateIds.has(page.template_id)) return false
    if (templateLayouts) {
      const layout = templateLayouts.get(page.template_id)
      if (!layout || !isContentComplete(layout, page.content)) return false
    }
    return true
  })
}

export function templatesInUse(presentations: { topic_id: string; pages: Page[] }[], templateId: string): string[] {
  return presentations
    .filter((p) => (p.pages ?? []).some((page) => page.template_id === templateId))
    .map((p) => p.topic_id)
}
