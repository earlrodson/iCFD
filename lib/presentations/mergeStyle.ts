import type { BoxSpacing, Style } from './types'

function mergeBoxSpacing(base: BoxSpacing | undefined, override: BoxSpacing | undefined): BoxSpacing | undefined {
  if (!base && !override) return undefined
  return { ...base, ...override } as BoxSpacing
}

// Page-level overrides win per-key; unset keys fall back to the template's default_style.
// padding/margin merge per-side rather than replacing the whole box, so a page overriding only
// one side still inherits the template's other three.
export function mergeStyle(templateDefault: Style | undefined, pageOverride: Style | undefined): Style {
  return {
    ...(templateDefault ?? {}),
    ...(pageOverride ?? {}),
    padding: mergeBoxSpacing(templateDefault?.padding, pageOverride?.padding),
    margin: mergeBoxSpacing(templateDefault?.margin, pageOverride?.margin),
  }
}
