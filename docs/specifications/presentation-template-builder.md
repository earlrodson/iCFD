---
schema_version: 1
id: presentation-template-builder
title: Presentation template builder with per-page layout, styling and notes
type: feature
status: new
priority: medium
owners: [earlrodson]
estimate_hours: 0
hours_logged: 0
created: 2026-10-25
updated: 2026-10-25
relates_to: [admin-pages-pagination]
---

## Description
Today `presentations` (`supabase/migrations/20260808101155_presentations.sql`) is one row per
topic holding a flat `slides: {heading, bullets}[]` JSONB blob, authored in
`app/admin/presentations/page.tsx` and rendered by `components/presentations/SlideViewer.tsx`.
There is no concept of a reusable template, no per-slide layout choice, no speaker notes, and no
styling control beyond the app's fixed card/typography scale. This feature lets an admin define
reusable presentation **templates** (a named set of page layouts with default styling), build a
presentation out of pages that each pick a template, and tune per-page colors, text, padding,
margins, text styles and transition effects — without touching code for every new look.

## Traceability & Strategic Intent
- **Outcome Alignment:** Presentation authoring stays admin-only, low-code content work (same
  operating model as `content/topics/seed` and the quiz pipeline) instead of requiring a dev to
  hardcode new slide layouts in `SlideViewer.tsx`.
- **Strategy Intent:** CFD staff/presenters (the `presenter` admin role already exists in the
  `admins_role_check` constraint) producing on-brand, visually varied presentations for parish
  teaching sessions without engineering involvement per topic.
- **Execution Intent:** The current schema conflates *content* and *presentation* — a slide's
  heading/bullets and its visual treatment are the same object with no separation, so there is no
  way to reuse a look across slides/topics or add notes without a breaking schema change.
- **Benefit Hypothesis:**
  - *By implementing:* template-backed pages with a style/attribute layer and speaker notes.
  - *We will improve:* authoring speed and visual consistency for new presentations, and unlock
    presenter-only notes for live teaching use.
  - *As measured by:* number of presentations created per month after launch vs. baseline;
    proportion of presentations using a non-default template.

## Product Context
- **Customer Context:** Internal persona only — admins with role `admin` or `presenter` (per
  `getAdminClient(['admin', 'presenter'])` in `app/api/admin/presentations/route.ts`); `editor`
  keeps read-only GET access. No end-user-facing behavior changes except the viewer rendering
  richer layouts and (for admins) an optional presenter-notes panel.
- **Operating Context:** Next.js App Router + Supabase/Postgres, consistent with the rest of
  `/admin`. All data continues to live in `presentations`-adjacent tables; no new external
  service. Existing RLS gate (`published = true AND is_cfd_member AND admins` — see
  `20260810021140_presentations_admin_cfd_gate.sql`) is unaffected and must keep applying to the
  new schema.
- **Ecosystem Context:** No external APIs. Reuses the existing `admins` role model and
  `user_settings.is_cfd_member` gate. `tools/generate-presentation.ts` / `import-presentation.ts`
  / `promote-presentation.ts` currently assume the flat `{heading, bullets}` shape and must be
  updated or explicitly deprecated (see Decisions & risks).
- **Regulatory Context:** None beyond existing RLS/auth — no new PII is introduced.

## Current vs. proposed data model

**Current** (`presentations` table, one row per `topic_id`):
```
slides: [{ heading: string, bullets: string[] }]
```

**Proposed:**

```
presentation_templates
  id            uuid PK
  name          text UNIQUE NOT NULL        -- e.g. "Title + Bullets", "Full Image", "Quote"
  layout        text NOT NULL               -- enum, see Layout kinds below
  default_style jsonb NOT NULL DEFAULT '{}' -- Style object, see below — seeds new pages
  created_by    uuid REFERENCES admins(user_id)
  created_at    timestamptz NOT NULL DEFAULT now()
  updated_at    timestamptz NOT NULL DEFAULT now()

presentations                                -- existing table, slides column reshaped
  topic_id      text PRIMARY KEY             -- unchanged
  pages         jsonb NOT NULL               -- replaces `slides`, see Page object below
  published     boolean NOT NULL DEFAULT false
  created_at    timestamptz NOT NULL DEFAULT now()
  last_updated  timestamptz NOT NULL DEFAULT now()
```

`Page` object (one array entry in `presentations.pages`):
```ts
{
  template_id: string          // FK to presentation_templates.id
  content: {                   // shape depends on the template's `layout`
    heading?: string
    bullets?: string[]
    body?: string
    image_url?: string
    quote?: string
    attribution?: string
  }
  notes?: string                // presenter-only speaker notes, never shown to the audience
  style?: StyleOverride         // per-page overrides layered on top of the template's default_style
  transition?: 'none' | 'fade' | 'slide' | 'zoom'
}
```

`Style` / `StyleOverride` object (same shape, template-level is the default, page-level overrides
merge shallowly over it at render time):
```ts
{
  background_color?: string     // hex/CSS color
  text_color?: string
  heading_font_size?: 'sm' | 'md' | 'lg' | 'xl'
  body_font_size?: 'sm' | 'md' | 'lg'
  font_family?: string           // constrained to an allowlist, not free-form
  text_align?: 'left' | 'center' | 'right'
  padding?: { top: number; right: number; bottom: number; left: number }   // px
  margin?: { top: number; right: number; bottom: number; left: number }   // px
}
```

Layout kinds (`presentation_templates.layout`, fixed enum, extend only by adding a value + a
matching renderer): `title-only`, `title-bullets`, `title-body`, `two-column`, `full-image`,
`quote`.

## Platform & Operating Context (migration path)
- Add `presentation_templates` table (new) and a migration that adds `pages` to `presentations`,
  backfills it from the existing `slides` column (`{heading, bullets}` → `{template_id: <seeded
  "Title + Bullets" template id>, content: {heading, bullets}}`), then drops `slides` in a
  follow-up migration once backfill is verified — never drop and add in the same migration file
  per this project's existing migration-safety practice.
- Seed one default template ("Title + Bullets") matching today's only layout so existing
  presentations keep rendering identically immediately after migration, with zero manual
  re-authoring required.
- `presentation_templates` needs its own RLS: admins manage (`FOR ALL`, same predicate as
  `presentations`' existing admin policy), and SELECT is also admin-only (unlike `presentations`,
  templates are never shown to end users — only used server-side/in the admin UI to render pages).

## Behavior Specifications

```gherkin
Scenario: Admin creates a reusable template
  Given I am signed in as an admin or presenter
  When I open the template manager and create a template named "Quote Slide" with layout "quote"
    and set default background color, text color, and padding
  Then the template is saved and appears in the template picker when authoring any presentation page

Scenario: Admin builds a presentation from templates
  Given a presentation draft for topic "holy-eucharist" with no pages
  When I add a page, choose the "Title + Bullets" template, fill in heading/bullets,
    add speaker notes, and save
  Then the page is persisted with its template_id, content, and notes
    and the page renders using the template's layout and default style

Scenario: Admin overrides styling on a single page
  Given a page using the "Title + Bullets" template
  When I open the page's style panel and change background color, padding, and text alignment
  Then only that page's rendering reflects the override
    and the template's default_style is unchanged for other pages using it

Scenario: Admin sets a transition effect
  Given a page in an existing presentation
  When I set its transition to "fade"
  Then the viewer applies a fade transition when navigating to/from that page

Scenario: Presenter views speaker notes
  Given a published presentation with notes on some pages
  When an admin/presenter opens the presentation viewer in presenter mode
  Then the current page's notes are visible in a notes panel
    and notes are never present in the response/DOM for a non-admin viewer

Scenario: Deleting a template in use
  Given a template is referenced by at least one page in a presentation
  When an admin attempts to delete that template
  Then the deletion is blocked with an explanatory error
    naming which presentations reference it
```

## Acceptance criteria
- [ ] Admin can create, edit, and delete presentation templates (name, layout kind, default style)
- [ ] Admin can add a page to a presentation and assign it any existing template
- [ ] Admin can edit a page's content fields matching its template's layout
- [ ] Admin can add/edit/remove per-page speaker notes
- [ ] Admin can override background color, text color, font size, font family (from allowlist),
      text alignment, padding, and margin per page, independent of the template default
- [ ] Admin can set a transition effect per page (`none`/`fade`/`slide`/`zoom`)
- [ ] Deleting a template that is referenced by any presentation page is blocked with a clear error
- [ ] Existing presentations render unchanged immediately after migration (backfill verified
      against at least one real topic before `slides` is dropped)
- [ ] Speaker notes are excluded from any response/query path reachable by a non-admin viewer
- [ ] `pnpm lint && pnpm type-check && pnpm test` pass; `SlideViewer` has test coverage for layout
      selection, style override merging, and notes visibility gating

## Todos
- [ ] Draft migration: `presentation_templates` table + RLS (@earlrodson, est 2h)
- [ ] Draft migration: `presentations.pages` column + backfill from `slides` (@earlrodson, est 2h)
- [ ] Follow-up migration: drop `presentations.slides` after backfill verified (@earlrodson, est 1h)
- [ ] Template manager admin UI (CRUD) (@earlrodson, est 4h)
- [ ] Page editor: template picker + per-layout content fields + notes field (@earlrodson, est 4h)
- [ ] Style panel: color/font/alignment/padding/margin controls with merge-over-template preview (@earlrodson, est 4h)
- [ ] `SlideViewer` rewrite: layout-aware renderer + transition effects + presenter notes panel (@earlrodson, est 5h)
- [ ] Update `tools/generate-presentation.ts` / `import-presentation.ts` / `promote-presentation.ts` for the new `pages` shape (@earlrodson, est 3h)
- [ ] Update `app/api/admin/presentations/route.ts` validation for `pages`/templates (@earlrodson, est 2h)

## Daily log
- 2026-10-25 (@earlrodson, 0h): Reviewed existing `presentations` schema, admin UI, viewer, and
  RLS; drafted this spec covering template/page/style separation.

## Decisions & risks
- **Decided (2026-10-25):** v1 ships page-level transitions only (`none`/`fade`/`slide`/`zoom` on
  navigate, as scoped in the Page object above). Element-level entrance/exit animations (per
  bullet/image fly-in, timed sequences, click-to-advance reveal) and a presentation-level
  theme/master (shared logo/palette/font pair that templates inherit from) are explicitly deferred
  to a fast-follow enabler — not part of this feature's acceptance criteria. Also deferred:
  background media beyond solid color, presenter-mode timer/next-slide preview, PDF/PPTX export,
  and slide-reorder/duplicate/undo in the page editor. Revisit after v1 ships and real authoring
  usage shows which of these are actually needed.
- **Open decision:** whether `tools/generate-presentation.ts` (AI-assisted generation) should be
  extended to pick/assign templates automatically, or always fall back to a single default
  template and leave template/style curation to the admin. Needs a call before the generation
  tool is touched — out of scope to decide unilaterally per this project's DECISIONS.md practice.
- **Risk:** backfilling `slides → pages` is a one-way migration; must be verified against at least
  one real presentation in a lower environment before the follow-up migration drops `slides`.
- **Risk:** free-form `font_family`/color values risk visually breaking the viewer (e.g. unreadable
  contrast) — mitigated by constraining `font_family` to an allowlist; color contrast validation
  is out of scope for v1 but flagged here for a future enabler.

## Links
- PR:
- Branch:
