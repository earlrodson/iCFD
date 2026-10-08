---
schema_version: 1
id: social-login-admin-toggle
title: Admin toggle to hide Google/Apple login options
type: feature
status: validating
priority: medium
owners: [earlrodson]
estimate_hours: 3
hours_logged: 1.5
created: 2026-10-08
updated: 2026-10-08
---

## Description
Google and Apple OAuth sign-in buttons on the account page are currently
hardcoded and always rendered with no way to hide them without a code
deploy. Add an admin-configurable toggle, backed by the existing
`site_config` table, so each provider's button can be shown/hidden
independently from the admin settings page.

## Traceability & Strategic Intent
- **Outcome Alignment:** Give admins operational control over auth surface
  without requiring a deploy (e.g. a provider misconfigured or disabled in
  Supabase shouldn't show a broken button to users).
- **Strategy Intent:** Admin self-service over auth methods, same pattern as
  existing `site_config`-driven settings (app name, translation type).
- **Execution Intent:** Gate rendering of each OAuth button behind a
  per-provider config flag read at runtime.
- **Benefit Hypothesis:**
  - *By implementing:* Config-driven visibility for Google/Apple login
    buttons.
  - *We will improve:* Operational flexibility and reduce broken-login
    support cases.
  - *As measured by:* Ability to hide a provider's button without a deploy,
    verified in admin UI.

## Product Context
- **Customer Context:** Admins managing site configuration; end users on the
  `/account` sign-in page who should not see a button for a disabled
  provider.
- **Operating Context:** Next.js App Router app, Supabase-backed
  `site_config` key/value table (RLS intentionally disabled, 8 rows today).
  Read via the existing `useSiteConfig` hook.
- **Ecosystem Context:** Supabase Auth OAuth providers (Google, Apple)
  configured at the Supabase project level; this toggle only controls UI
  visibility in this app, not the provider's enabled state in Supabase.
- **Regulatory Context:** None.

## Behavior Specifications

```gherkin
Scenario: Admin disables Google login
  Given the admin sets "google_login_enabled" to false in the admin config page
  When a user visits the account/sign-in page
  Then the Google login button is not rendered

Scenario: Admin disables Apple login
  Given the admin sets "apple_login_enabled" to false in the admin config page
  When a user visits the account/sign-in page
  Then the Apple login button is not rendered

Scenario: Default behavior with no config set
  Given no "google_login_enabled" or "apple_login_enabled" row exists in site_config
  When a user visits the account/sign-in page
  Then both Google and Apple login buttons are rendered (default enabled)
```

## Acceptance criteria
- [x] `site_config` has `google_login_enabled` and `apple_login_enabled`
      keys, defaulting to enabled when absent.
- [x] `app/account/page.tsx` conditionally renders each OAuth button based on
      the corresponding config value via `useSiteConfig`.
- [x] Admin config page (`app/admin/page.tsx`) exposes both flags — via the
      existing generic "App Config" list (plain key/value rows), same
      pattern as `home_show_recommended`; no dedicated toggle UI built.
- [x] Disabling a provider hides only that provider's button; the other
      remains unaffected.
- [x] No change to Supabase provider configuration itself — this is a UI
      visibility toggle only.
- [ ] Migration applied to the live DB (pending next deploy /
      `pnpm run vercel-build`, which runs `scripts/db-push.mjs`
      automatically).

## Todos
- [x] Add `google_login_enabled`/`apple_login_enabled` keys to `site_config` (@earlrodson, est 0.5h, due 2026-10-08, done 2026-10-08)
- [x] Wire conditional rendering in `app/account/page.tsx` (@earlrodson, est 1h, due 2026-10-08, done 2026-10-08)
- [x] Manual verification: typecheck, lint, test all pass (@earlrodson, est 0.5h, due 2026-10-08, done 2026-10-08)
- [ ] Verify live in browser after migration deploys: toggle each flag in /admin, confirm button show/hide on /account (@earlrodson, est 0.5h)

## Daily log
- 2026-10-08 (@earlrodson, 0h): Spec created from investigation of current hardcoded login buttons and existing site_config pattern.
- 2026-10-08 (@earlrodson, 1.5h): Implemented — migration `20261008000000_social_login_toggles.sql`, `useSiteConfig` getters `googleLoginEnabled`/`appleLoginEnabled`, conditional rendering in `app/account/page.tsx` for both buttons and the OAuth divider. `pnpm type-check`, `pnpm test` pass; `pnpm lint` has one pre-existing, unrelated error in `tools/audit-scripture-refs.ts`.

## Decisions & risks
- Using `site_config` (not a new table/migration) since it already has an
  admin UI and RLS is intentionally open on it — consistent with existing
  config fields.
- Default-enabled-when-absent avoids a required migration/backfill step.
- No dedicated admin toggle UI was built — the generic "App Config" section
  in `app/admin/page.tsx` already renders every `site_config` row as an
  editable text field, exactly how `home_show_recommended` is managed today.
  Adding checkbox UI would be a nice-to-have, not required by the AC as
  written; flagged here in case product wants a friendlier control later.
- Migration has not been pushed to the live Supabase project yet — it
  applies automatically on the next deploy via `scripts/db-push.mjs`.

## Links
- PR:
- Branch:
