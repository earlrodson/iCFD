---
schema_version: 1
id: presentation-animation-theme-enabler
title: Element animations, theming, and authoring polish for presentations
type: enabler
status: new
priority: low
owners: [earlrodson]
estimate_hours: 0
hours_logged: 0
created: 2026-10-25
updated: 2026-10-25
relates_to: [presentation-template-builder]
---

## Description
[[presentation-template-builder]] scopes v1 to page-level transitions only (`none`/`fade`/`slide`/
`zoom` when navigating between pages). This enabler captures everything deliberately deferred out
of v1 per the 2026-10-25 decision logged there: element-level entrance/exit animations, a
presentation-level theme/master, background media beyond solid color, presenter-mode timer/preview,
export, and page-editor authoring polish (reorder/duplicate/undo). It exists so this scope isn't
re-discussed from scratch later and isn't silently lost.

## Traceability & Technical Intent
- **Outcome / Strategy Alignment:** Same as [[presentation-template-builder]] — admin/presenter
  authoring quality and visual polish for CFD teaching presentations, without requiring engineering
  per presentation.
- **Technical Intent:** v1's `Page.style`/`transition` model (page-level, single-value fields) has
  no concept of per-element timing/sequencing or shared cross-template defaults. Adding those
  properly needs a richer data shape (an animation *sequence* per page, and a theme table templates
  inherit from) rather than bolting more enum values onto the existing `Page`/`Style` objects — hence
  a separate enabler instead of scope creep on v1.
- **Benefit Hypothesis:**
  - *By implementing:* element-level animation sequencing, a shared presentation theme/master, and
    authoring-UX polish (reorder/duplicate/undo, background media, presenter timer, export).
  - *We will improve:* perceived production quality of presentations and authoring speed for
    admins building multi-presentation sets that should share a consistent look.
  - *As measured by:* reduced per-page style-override rate once a theme exists (pages relying on
    template/theme defaults vs. overriding every field); qualitative feedback from presenters using
    timer/notes in live sessions.

## Platform & Operating Context
- **Ecosystem Context:** Builds directly on the `presentation_templates` / `presentations.pages`
  schema introduced by [[presentation-template-builder]] — do not start this work until that
  migration has shipped and the `slides` column has been dropped (backfill verified).
- **Operating Context:** Same stack — Next.js App Router, Supabase/Postgres, no new external
  service, except PDF/PPTX export which may need a server-side rendering dependency (library choice
  is an open decision below, not assumed here).
- **Regulatory Context:** None beyond what v1 already established.

## Scope (deferred items from presentation-template-builder, 2026-10-25 decision)
1. **Element-level entrance/exit animations** — animate individual content blocks (heading, each
   bullet, image) in and out, not just the whole page. Needs:
   - An animation *sequence* per page: ordered list of `{target: element ref, type: fade|fly-in-*|zoom|…, trigger: on-load|on-click|with-previous|after-previous, duration, delay, easing}`.
   - A sequencing editor in the page editor (order, trigger, timing per element) — materially more
     UI than the current single transition dropdown.
2. **Presentation-level theme/master** — a `presentation_themes` table (or a `theme_id` column on
   `presentations`) holding a shared logo, color palette, and font pair that templates inherit
   their `default_style` from, so updating a theme updates every template using it instead of
   editing each template individually.
3. **Background media beyond solid color** — image or gradient backgrounds per template/page,
   including an upload/asset-management path (likely Supabase Storage).
4. **Presenter-mode extras** — a timer and a next-page preview alongside the notes panel already
   shipped in v1's `SlideViewer` presenter mode.
5. **Export** — PDF and/or PPTX export of a published presentation for use outside the app.
6. **Page-editor authoring polish** — drag-to-reorder pages, duplicate page, undo/redo, and draft
   autosave (today's editor has none of these; v1 only needs add/edit/remove in order).
7. **Accessibility pass** — alt text on images, explicit reading order for screen readers, and a
   minimum contrast check on color overrides (flagged as a risk in v1, not addressed there).

## Behavior Specifications

```gherkin
Scenario: Admin sequences bullet reveals
  Given a page using a template with multiple bullets
  When I open the animation sequence editor and set each bullet to "fly-in-from-left" triggered "on-click"
  Then viewing the page in presenter/audience mode reveals one bullet per advance, in the order set

Scenario: Admin updates a shared theme
  Given two templates both inheriting from theme "CFD Brand"
  When I change the theme's primary color
  Then both templates' default styling reflects the new color
    without editing either template individually
  And any page with an explicit style override on that field is unaffected

Scenario: Presenter uses the live timer
  Given an admin/presenter is viewing a presentation in presenter mode
  When they start the session
  Then an elapsed-time timer and a preview of the next page are visible
    alongside the existing notes panel, none of which are visible to the audience view

Scenario: Admin exports a presentation
  Given a published presentation
  When the admin requests a PDF export
  Then a PDF is generated reflecting each page's template, content, and style
    (animations and transitions are not expected to be represented in a static export)
```

## Acceptance criteria
- [ ] Admin can define an ordered animation sequence per page with trigger/duration/delay/easing
      per content block
- [ ] A `presentation_themes` concept exists and templates can inherit default style from a theme;
      changing a theme updates all templates/pages that don't have an explicit override
- [ ] Admin can set a background image or gradient per template/page
- [ ] Presenter mode shows an elapsed timer and next-page preview, visible only to admins/presenters
- [ ] Admin can export a published presentation to PDF
- [ ] Page editor supports drag-to-reorder, duplicate, undo, and autosave of in-progress edits
- [ ] Images in page content require (or default to empty, flagged) alt text; contrast between
      configured text/background colors is checked and flagged below an accessible threshold

## Todos
- [ ] Decide PDF/PPTX export approach (server-side render lib vs. client-side) (@earlrodson, est 1h)
- [ ] `presentation_themes` migration + inheritance resolution order (theme → template → page) (@earlrodson, est 3h)
- [ ] Animation sequence data shape + sequencing editor UI (@earlrodson, est 6h)
- [ ] Background media upload path via Supabase Storage (@earlrodson, est 3h)
- [ ] Presenter-mode timer + next-page preview (@earlrodson, est 2h)
- [ ] Page editor: reorder/duplicate/undo/autosave (@earlrodson, est 4h)
- [ ] Export implementation (@earlrodson, est 5h)
- [ ] Accessibility checks: alt text requirement + contrast validation (@earlrodson, est 3h)

## Daily log
- 2026-10-25 (@earlrodson, 0h): Created as the fast-follow counterpart to the 2026-10-25 v1 scoping
  decision in [[presentation-template-builder]].

## Decisions & risks
- **Blocked on:** [[presentation-template-builder]] shipping first — this enabler assumes the
  `presentation_templates` / `pages` schema already exists and `slides` has been dropped.
- **Open decision:** export library/approach not yet chosen — needs a spike before estimating the
  export todo with confidence.
- **Risk:** animation sequencing is the most complex item here (ordered, per-element, multi-trigger
  state) — consider splitting it into its own enabler if it turns out to dominate this one's scope
  once design starts.

## Links
- PR:
- Branch:
