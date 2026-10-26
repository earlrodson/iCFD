import { LAYOUTS, STYLE_KEYS, TRANSITIONS, type Page, type Style } from './types'

export function isValidStyle(style: unknown): style is Style {
  if (typeof style !== 'object' || style === null) return false
  return Object.keys(style).every((k) => (STYLE_KEYS as string[]).includes(k))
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
  if (typeof p.content !== 'object' || p.content === null) return false
  if (p.style !== undefined && !isValidStyle(p.style)) return false
  if (p.transition !== undefined && !(TRANSITIONS as readonly string[]).includes(p.transition)) return false
  if (p.notes !== undefined && typeof p.notes !== 'string') return false
  return true
}

// Shape-only validation — does not check template_id exists in presentation_templates
// (callers that have DB access should also verify referenced ids, e.g. via knownTemplateIds).
export function isValidPages(pages: unknown, knownTemplateIds?: Set<string>): pages is Page[] {
  if (!Array.isArray(pages) || pages.length === 0) return false
  return pages.every((page) => {
    if (!isValidPage(page)) return false
    if (knownTemplateIds && !knownTemplateIds.has(page.template_id)) return false
    return true
  })
}

export function templatesInUse(presentations: { topic_id: string; pages: Page[] }[], templateId: string): string[] {
  return presentations
    .filter((p) => (p.pages ?? []).some((page) => page.template_id === templateId))
    .map((p) => p.topic_id)
}
