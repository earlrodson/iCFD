import type { Style } from './types'

// Page-level overrides win per-key; unset keys fall back to the template's default_style.
export function mergeStyle(templateDefault: Style | undefined, pageOverride: Style | undefined): Style {
  return { ...(templateDefault ?? {}), ...(pageOverride ?? {}) }
}
