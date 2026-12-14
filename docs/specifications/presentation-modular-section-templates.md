---
schema_version: 1
id: presentation-modular-section-templates
title: Modular section-based presentation templates (preset-fraction splits)
type: feature
status: new
priority: medium
owners: [earlrodson]
estimate_hours: 0
hours_logged: 0
created: 2026-10-26
updated: 2026-10-26
relates_to: [presentation-template-builder, presentation-animation-theme-enabler]
---

## Description
`presentation-template-builder` (shipped) gives a template one fixed `layout` from a closed enum
(`title-only`, `title-bullets`, `title-body`, `two-column`, `full-image`, `quote`) with a single
content blob per page. This feature replaces that fixed-enum model with a **modular section tree**:
a template is built from header/body/footer rows, and any section can be split — horizontally or
vertically — into preset fractions (full, 1/2, 1/4, 3/4), recursively, to build arbitrary grid
layouts (e.g. a body split into a 3/4 + 1/4 column pair, with the 1/4 column further split into two
stacked halves). Every leaf section is independently selectable and stylable: clicking it reveals a
hover toolbar to change its background/text color, text size, and alignment, scoped to that section
only. Free-drag resize (arbitrary, non-preset widths/heights) is explicitly out of scope for this
feature — see Decisions & risks.

## Traceability & Strategic Intent
- **Outcome Alignment:** Extends the same low-code authoring goal as `presentation-template-builder`
  — admins build varied, on-brand layouts without a developer adding a new fixed `Layout` enum value
  and matching `SlideViewer` renderer for every new look.
- **Strategy Intent:** CFD staff/presenters need layouts the current 6 fixed kinds can't express
  (e.g. an uneven 3/4+1/4 column split, or a footer split into two independently styled halves)
  without engineering involvement.
- **Execution Intent:** The fixed `Layout` enum conflates "how many regions" with "what's in each
  region" into one closed set of named shapes. A section tree separates structure (how a template's
  space is subdivided) from content (what fills each leaf), making new shapes a configuration
  action instead of a code change.
- **Benefit Hypothesis:**
  - *By implementing:* a recursive, preset-fraction section tree with per-leaf click-to-style.
  - *We will improve:* the variety of layouts admins can self-serve without a code change, and
    reduce future "add a new layout kind" engineering requests to zero for anything expressible as
    row/column splits.
  - *As measured by:* number of distinct section-tree shapes in use across templates post-launch;
    zero new `Layout`-enum-style code changes requested for shape variations after this ships.

## Product Context
- **Customer Context:** Same internal-only persona as `presentation-template-builder` — `admin`/
  `presenter` roles author; `editor` keeps read-only access. No new end-user-facing surface beyond
  the viewer rendering a tree instead of a fixed switch.
- **Operating Context:** Same stack (Next.js App Router, Supabase/Postgres, Tailwind). This is a
  schema/editor/viewer evolution of the tables shipped in `presentation-template-builder`
  (`presentation_templates`, `presentations.pages`), not a new table.
- **Ecosystem Context:** No external services. `tools/generate-presentation.ts` /
  `import-presentation.ts` currently assume the fixed-layout `Page.content` shape and must either be
  updated for the new per-leaf content map or explicitly scoped out of this feature (see Todos).
- **Regulatory Context:** None beyond existing RLS/auth, unchanged from `presentation-template-builder`.

## Current vs. proposed data model

**Current** (`presentation-template-builder`, shipped):
```ts
PresentationTemplate { id, name, layout: Layout, default_style: Style, ... }
Page { template_id, content: PageContent, notes?, style?: Style, transition? }
```
`content`'s shape is implicitly dictated by `layout` (e.g. `title-bullets` expects `heading` +
`bullets`) — a page cannot express a shape `layout` doesn't already enumerate.

**Proposed** — `presentation_templates.layout` (enum) is replaced by `presentation_templates.sections`
(a tree), and `Page.content` (one flat object) is replaced by `Page.leaves` (a map keyed by leaf id):

```ts
type Fraction = '1' | '1/2' | '1/4' | '3/4'     // preset sizes only — see Decisions & risks
type SplitDirection = 'row' | 'column'           // row = side-by-side (splits width)
                                                  // column = stacked (splits height)
type LeafKind = 'text' | 'bullets' | 'image' | 'quote'

interface SectionSplit {
  id: string
  direction: SplitDirection
  children: { size: Fraction; node: SectionNode }[]   // children's sizes must sum to '1'
}

interface SectionLeaf {
  id: string
  kind: LeafKind                 // fixed at template-authoring time; pages fill matching content
  required: boolean              // server-enforced: a page can't be saved as "complete" without
                                  // non-empty content for every required leaf — mirrors
                                  // REQUIRED_CONTENT_FIELDS/isContentComplete from the shipped v1
                                  // feature, generalized from fixed field names to leaf ids
  default_style?: Style          // per-leaf default, same Style shape as today's template-level default
}

type SectionNode = SectionSplit | SectionLeaf

type RowHeightPreset = 'equal' | 'large-header' | 'large-body' | 'large-footer'
// Named presets, not a per-row Fraction triple — Fraction = {1, 1/2, 1/4, 3/4} cannot represent
// most positive 3-way splits summing to 1 (the only combo is a permutation of 1/4+1/4+1/2), so a
// per-row Fraction triple would make most row-height combinations impossible to express or
// validate. See Decisions & risks.

interface PresentationTemplate {
  id: string
  name: string
  sections: {                    // the template's root — always 3 stacked rows by convention
    header: SectionNode
    body: SectionNode
    footer: SectionNode
  }
  row_heights: RowHeightPreset    // maps to fixed percentages per preset, not freely adjustable
  created_at: string
  updated_at: string
}

type LeafContent =
  | { kind: 'text'; value: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'image'; url: string }
  | { kind: 'quote'; text: string; attribution?: string }

interface Page {
  template_id: string
  leaves: Record<string, { content: LeafContent; style?: Style }>  // keyed by SectionLeaf.id
  notes?: string
  transition?: 'none' | 'fade' | 'slide' | 'zoom'                  // unchanged from shipped v1
}
```

`Style` is reused unchanged from `presentation-template-builder` (`background_color`, `text_color`,
`heading_font_size`, `body_font_size`, `font_family`, `text_align`, `padding`, `margin`) — this is
the mechanism behind "color, text size" per-element adjustment. "Position" is scoped to `text_align`
plus the leaf's place in the section tree (which fraction/slot it occupies) — not free XY placement
(see Decisions & risks).

## Platform & Operating Context (migration path)
- Add `presentation_templates.sections` (jsonb, nullable) and `row_heights` (jsonb, nullable)
  alongside the existing `layout`/`default_style` columns — additive, not destructive.
- Backfill: for every existing template, auto-generate an equivalent `sections` tree from its
  `layout` value (e.g. `title-bullets` → `{header: leaf(text), body: leaf(bullets), footer: leaf
  that's empty/hidden}`; `two-column` → `{header: leaf(text), body: split(row, [1/2 leaf, 1/2
  leaf]), footer: leaf}`) so every existing template keeps rendering identically with zero
  re-authoring. This mirrors the non-destructive `slides → pages` backfill pattern from
  `presentation-template-builder`.
- Backfill `presentations.pages[].leaves` similarly from each page's existing flat `content`,
  mapping old field names (`heading`, `bullets`, `body`, `image_url`, `quote`, `attribution`) onto
  the generated template's leaf ids.
- `SlideViewer` and the admin page editor both switch to rendering `sections` (recursive tree
  renderer) when present, falling back to the legacy fixed-`layout` switch only for any template
  row where backfill hasn't run yet. Drop `layout`/`default_style`/flat `content` in a follow-up
  migration only after confirming every template and page has a non-null `sections`/`leaves` value
  — never in the same migration as the backfill, per this project's migration-safety convention.
- **Changing a leaf's `kind` on a template already referenced by pages is guarded the same way
  template `layout` changes are guarded today**: `app/api/admin/presentation_templates/route.ts`'s
  existing `findReferencingTopics` helper (built for the shipped v1 PATCH/DELETE in-use checks) is
  reused as-is — PATCH on `sections` scans for any leaf whose `kind` changed, and if that leaf id is
  referenced by any page's `leaves` map, the request is blocked with the same 409 "would affect
  presentations already using this template: ..." shape already implemented. No new guard mechanism
  needed, only a new call site.

## Behavior Specifications

```gherkin
Scenario: Admin builds Template 1 (header/body/footer, all full-width)
  Given I am creating a new template
  When I accept the default header/body/footer rows without splitting any of them
  Then the template has three leaf sections, each occupying its full row

Scenario: Admin builds Template 2 (body split into two columns)
  Given I am editing a template's body row
  When I choose "split horizontally" and pick the 1/2 + 1/2 preset
  Then the body row becomes two leaf sections side by side, each sized to half the row's width

Scenario: Admin splits a section further (nested split)
  Given a leaf section already occupies 1/4 of a row
  When I select it and choose "split vertically" with the 1/2 + 1/2 preset
  Then that 1/4-wide area is replaced by two stacked leaf sections, each half its height

Scenario: Admin styles one leaf section
  Given a page using a two-column template
  When I click the right-column leaf and use its hover toolbar to set a background color,
    text size, and alignment
  Then only that leaf's rendering reflects the change
    and the left-column leaf and other pages using the same template are unaffected

Scenario: Admin fills content into a leaf matching its kind
  Given a leaf section of kind "bullets"
  When I edit that page and enter bullet items for that leaf
  Then the content is stored keyed to that leaf's id
    and the leaf renders a bulleted list in the viewer

Scenario: Changing a leaf's kind is blocked while a page still uses it
  Given a template leaf of kind "bullets" is referenced by a page's content
  When an admin tries to change that leaf's kind to "image"
  Then the change is blocked with a 409 naming the referencing presentation(s)
    and the leaf's kind is unchanged until no page references it

Scenario: Saving a page with a required leaf left empty is rejected server-side
  Given a template leaf is marked required
  When a page is saved (via the admin UI, the JSON-import path, or direct API/tooling call) with
    that leaf's content empty
  Then the server rejects the save, not only the admin UI's client-side validation

Scenario: Existing (pre-migration) templates and pages render unchanged
  Given a template authored before this feature shipped (fixed `layout`, no `sections`)
  When the backfill migration runs
  Then the template gains an equivalent `sections` tree and every page referencing it gains a
    matching `leaves` map, and the rendered output is visually identical to before migration
```

## Acceptance criteria
- [ ] Admin can build a template as header/body/footer rows with adjustable row heights, chosen
      from a fixed named-preset list (`equal`/`large-header`/`large-body`/`large-footer`)
- [ ] Admin can split any section horizontally or vertically into preset fractions (full, 1/2, 1/4,
      3/4), recursively, to build the two example templates in the request (3 full-width rows; and
      a 1/1 header, 1/2+1/2 body, 1/1 footer) plus arbitrary deeper nestings
- [ ] Admin can select a leaf section (click) and see a hover toolbar to adjust its background
      color, text color, text size, and text alignment, independent of sibling leaves
- [ ] Admin can assign a content kind (text/bullets/image/quote) to a leaf when authoring the
      template, and fill matching content per page
- [ ] Existing templates/pages (pre-migration) are backfilled to the new shape and render
      pixel-equivalent output with zero manual re-authoring
- [ ] `SlideViewer` renders the section tree recursively (not a fixed per-layout switch)
- [ ] Changing a template leaf's `kind` while any page references that leaf is blocked server-side
      (409, naming the referencing presentations) — same guard mechanism as the shipped v1
      layout-change-in-use check, reused via `findReferencingTopics`
- [ ] A page missing content for a `required` leaf is rejected by the server-side validator
      regardless of entry path (admin UI, JSON-import textarea, direct API call, or
      `tools/import-presentation.ts`) — not enforced only in the admin UI's client-side `validatePages`
- [ ] Section-tree nesting depth is capped (max 3 levels) and enforced by the validator, not just
      documented as a risk
- [ ] `pnpm lint && pnpm type-check && pnpm test` pass; section-tree validation (fractions sum to
      `1` per split, depth cap, leaf kinds match page content, required-leaf enforcement) and the
      tree renderer have test coverage

## Todos
- [ ] Draft migration: additive `sections`/`row_heights` columns + backfill generator from existing
      `layout` values (@earlrodson, est 3h)
- [ ] Follow-up migration: drop legacy `layout`/`default_style`/flat `content` columns once backfill
      is verified (@earlrodson, est 1h)
- [ ] Section-tree types + validator (fractions sum to 1, recursive depth limit, leaf-kind/content
      match) in `lib/presentations/` (@earlrodson, est 4h)
- [ ] Template editor UI: row height controls + split/merge controls with preset-fraction picker
      (@earlrodson, est 6h)
- [ ] Per-leaf hover toolbar component (color/text-size/alignment), reusing `StylePanel` primitives
      (@earlrodson, est 4h)
- [ ] Recursive section-tree renderer replacing `SlideViewer`'s fixed-layout switch (@earlrodson,
      est 5h)
- [ ] Page editor: per-leaf content inputs keyed by leaf id and kind (@earlrodson, est 4h)
- [ ] Update `tools/generate-presentation.ts` to always target the one fixed default template's
      known leaf ids (no AI-driven structure/kind selection — see Decisions & risks) and update
      `tools/import-presentation.ts` to validate `leaves` against the referenced template's section
      tree instead of flat `content` (@earlrodson, est 3h)
- [ ] Update `app/api/admin/presentation_templates/route.ts` and `.../presentations/route.ts`
      validation for `sections`/`leaves` (@earlrodson, est 3h)

## Daily log
- 2026-10-26 (@earlrodson, 0h): Scoped to preset-fraction splitting (no free-drag resize) per
  explicit decision; drafted this spec as a schema/editor/viewer evolution of the shipped
  `presentation-template-builder` feature rather than a parallel system.
- 2026-10-26 (@earlrodson, 0h): Resolved 4 review gaps before implementation: added the
  leaf-kind-change-in-use guard (reusing `findReferencingTopics`), moved required-leaf validation
  server-side into the data model (`SectionLeaf.required`) and acceptance criteria, promoted the
  nesting-depth cap from a risk note to an enforced acceptance criterion, and resolved the
  `generate-presentation.ts` open decision (pin to one fixed default template, no model-driven
  structure selection).
- 2026-10-26 (@earlrodson, 0h): Found and fixed a row_heights design flaw during implementation
  planning (per-row Fraction triple couldn't represent most 3-way splits) — replaced with a named
  preset enum before writing any code against the old shape.

## Decisions & risks
- **Decided (2026-10-26):** Preset-fraction splitting only for this feature — full, 1/2, 1/4, 3/4,
  both directions, applied recursively. Free-drag resize to arbitrary widths/heights is explicitly
  deferred to a future fast-follow (tracked informally here, not yet its own enabler doc) — it needs
  pointer-drag handling, live preview, and snapping logic with nothing in the codebase to reuse,
  which is a materially larger lift than a preset picker.
- **Decided (2026-10-26):** "Position" adjustment is scoped to `text_align` within a leaf plus the
  leaf's placement in the section tree (which fraction/slot), not free XY/absolute positioning —
  consistent with the free-drag deferral above.
- **Open decision:** whether the root is *always* exactly 3 rows (header/body/footer, as in both of
  the request's example templates) or whether a template can add/remove top-level rows. The data
  model above hardcodes 3 named rows for simplicity and to match both given examples exactly; revisit
  if a real template needs more or fewer top-level rows before implementation starts.
- **Risk:** this supersedes `presentation_templates.layout`, a column shipped and already in live
  use (`presentation-template-builder`, deployed 2026-10-25). The additive-then-drop migration path
  above is designed to avoid a repeat of that feature's own "NOT NULL with no default" near-miss —
  `sections`/`row_heights` must stay nullable until every row is backfilled and verified, mirroring
  the `slides → pages` precedent.
- **Decided (2026-10-26):** Section trees are capped at a **max nesting depth of 3**
  (row/body/footer root counts as depth 1), enforced by the validator rejecting any deeper split —
  not left as an unenforced risk. Promoted to an explicit acceptance criterion above.
- **Decided (2026-10-26):** Required-ness per leaf (`SectionLeaf.required`) is validated
  **server-side** in `lib/presentations/validate.ts` from the first implementation, the same place
  `isContentComplete`/`REQUIRED_CONTENT_FIELDS` lived for v1 — not added to the admin UI first and
  backfilled into the server later. This directly avoids a repeat of the v1 round-2 code-review
  finding (required-content validation existed only in `app/admin/presentations/page.tsx`'s client
  code, so the JSON-import textarea, direct API calls, and `tools/import-presentation.ts` could all
  bypass it).
- **Decided (2026-10-26):** `tools/generate-presentation.ts` is pinned to always generate against
  **one fixed default template** (3 full-width rows — header: `text`, body: `bullets`, footer:
  `text`, mirroring today's seeded "Title + Bullets" default) using that template's known, stable
  leaf ids. The model never chooses section structure, splits, or leaf kinds — it only fills content
  for the fixed leaf ids. Admins curate structure/splits manually afterward if a generated
  presentation needs a different shape. This resolves the open decision carried over from
  `presentation-template-builder` (same question, same answer: default-template fallback over
  model-driven template selection) and keeps the generation pipeline decoupled from the section-tree
  editor's complexity.
- **Decided (2026-10-26):** `row_heights` is a named preset enum (`equal`/`large-header`/
  `large-body`/`large-footer`, each mapping to fixed percentages), not a per-row `Fraction` triple
  as originally drafted. Found during implementation planning: `Fraction = {1, 1/2, 1/4, 3/4}`
  cannot represent most positive 3-way splits summing to `1` — the only combination is a
  permutation of `1/4 + 1/4 + 1/2` — so a per-row triple would make a validator requiring the sum
  to equal `1` effectively impossible to satisfy for most admin-chosen combinations. The `Fraction`
  set is unaffected for its actual use (splitting a section into 2+ children), where it works as
  specified.
- **Decided (2026-10-26):** Changing a template leaf's `kind` while in use is blocked via the
  existing `findReferencingTopics` helper (`app/api/admin/presentation_templates/route.ts`), reused
  as-is with a new call site that diffs old vs. new `sections` for any leaf whose `kind` changed —
  no new guard mechanism, no TOCTOU concerns beyond the already-accepted tradeoff documented on that
  helper in the shipped code.

## Links
- PR:
- Branch:
