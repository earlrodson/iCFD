---
schema_version: 1
id: cfd-membership-request-flow
title: "Be a CFD Member" self-service request flow from profile
type: feature
status: new
priority: medium
owners: [earlrodson]
estimate_hours: 14
hours_logged: 0
created: 2026-09-06
updated: 2026-09-06
relates_to: [user-address-nearest-chapter-lookup, org-structure-boards-officers]
---

## Description
Users can already enter a free-text address (`user_settings.location`) and
view their assigned chapter/diocese read-only, but there is no way for a
user to discover which chapter is nearest them or to ask to become a CFD
member — `is_cfd_member`, `chapter`, `diocese`, and `chapter_id` are all
admin-only-write today (enforced by a DB trigger added in
[[org-structure-boards-officers]] specifically to stop users setting their
own membership status). This feature adds a "Be a CFD Member" entry point
on the profile page that shows the user's nearest chapter(s) and lets them
submit a membership request naming the chapter they want to join, which an
admin then approves or rejects.

## Traceability & Strategic Intent
- **Outcome Alignment:** Grows verified CFD membership by giving users a
  clear, discoverable path to request membership tied to their actual
  nearest chapter, instead of an informal/offline process.
- **Strategy Intent:** Prospective members browsing their account page who
  don't know which chapter to contact or how to formally join.
- **Execution Intent:** Add a self-service request flow that respects the
  existing admin-only-write constraint on membership fields by routing
  through a new pending-request table an admin acts on, rather than
  loosening that trigger.
- **Benefit Hypothesis:**
  - *By implementing:* A "Be a CFD Member" button, nearest-chapter display,
    and a membership request/approval workflow.
  - *We will improve:* Time-to-membership for interested users and give
    admins a queue of real, chapter-scoped requests to act on instead of
    manual outreach.
  - *As measured by:* Number of membership requests submitted and approved
    per month; drop in "how do I join" support questions.

## Product Context
- **Customer Context:** Signed-in users on `app/account/page.tsx` who have
  entered an address but have no membership yet (`is_cfd_member` is false
  or null) and no assigned `chapter_id`.
- **Operating Context:** Next.js App Router, Supabase Postgres. Reuses the
  nearest-chapter lookup from [[user-address-nearest-chapter-lookup]] and
  the existing admin API pattern (`getAdminClient()`) established for
  chapters/board management in [[org-structure-boards-officers]].
- **Ecosystem Context:** Must not write directly to `user_settings.chapter`,
  `diocese`, `chapter_id`, or `is_cfd_member` from a user-authenticated
  request path — the trigger from
  `20260901080000_user_settings_admin_only_membership_fields.sql` (see
  [[org-structure-boards-officers]] Daily log, 2026-09-01) rejects any
  non-service-role write to those columns. This feature's request table is
  the mechanism that respects that boundary: users write to a new pending
  table; only the existing admin-authenticated API path writes to
  `user_settings`.
- **Regulatory Context:** None beyond what already governs `user_settings`
  (self-row RLS); a membership request carries the same personal-data
  sensitivity as the profile fields it's built from.

## Behavior Specifications

```gherkin
Scenario: User with no membership sees the "Be a CFD Member" button
  Given a signed-in user whose profile has `is_cfd_member` false or null
  When they view their account page
  Then a "Be a CFD Member" button is visible

Scenario: Existing member does not see the button
  Given a signed-in user whose profile has `is_cfd_member` true
  When they view their account page
  Then the "Be a CFD Member" button is not shown
  And their existing chapter/diocese is displayed as today

Scenario: User requests membership at their nearest chapter
  Given a user has a geocoded address and nearest chapters have been
    computed
  When they click "Be a CFD Member" and confirm a suggested chapter
  Then a membership request is created with status "pending", the chosen
    chapter, and the user's id
  And the button changes to a "Request pending" state until resolved

Scenario: User has no geocoded address yet
  Given a user has not entered an address, or their address failed to
    geocode
  When they click "Be a CFD Member"
  Then they are prompted to enter/confirm their address first
  And no membership request is created until a chapter can be suggested

Scenario: User picks a different chapter than the suggested nearest one
  Given nearest-chapter suggestions are shown
  When the user instead selects a different chapter from the full list
  Then the request is created for the chapter they selected, not
    necessarily the nearest one

Scenario: Admin approves a membership request
  Given a pending request exists for user "Jane" at "St. Example Parish"
  When an admin approves the request
  Then `user_settings.is_cfd_member` is set true, `chapter_id` is set to
    the requested chapter, and `membership_date` is set to today, via the
    existing admin-authenticated write path
  And the request's status becomes "approved"

Scenario: Admin rejects a membership request
  Given a pending request exists
  When an admin rejects it (optionally with a reason)
  Then the request's status becomes "rejected"
  And `user_settings` membership fields are left unchanged
  And the user can submit a new request afterward

Scenario: Duplicate pending request is prevented
  Given a user already has a pending membership request
  When they attempt to submit another one
  Then the second submission is rejected with a clear message pointing at
    the existing pending request
```

## Acceptance criteria
- [ ] A `membership_requests` table exists: `id`, `user_id`, `chapter_id`,
      `status` (`pending` | `approved` | `rejected`), `requested_at`,
      `resolved_at` (nullable), `resolved_by` (nullable, admin user id),
      `rejection_reason` (nullable text).
- [ ] RLS: a user can INSERT/SELECT their own requests only; only admins
      (via the existing `EXISTS (admins)` pattern or the admin-authenticated
      API route) can UPDATE status.
- [ ] A partial unique index (or equivalent check) prevents a second
      `pending` request per user while one already exists.
- [ ] "Be a CFD Member" button appears on `app/account/page.tsx` /
      `components/account/ProfileEditor.tsx` only when the current user's
      `is_cfd_member` is not true and no `pending` request exists for them;
      shows a "Request pending" state instead when one does.
- [ ] Clicking the button, with a geocoded address available, shows the
      nearest chapter(s) from [[user-address-nearest-chapter-lookup]] and
      lets the user confirm one or pick a different chapter from the full
      list.
- [ ] Clicking the button without a usable geocoded address first prompts
      the user to enter/confirm their address (reusing the existing address
      field), per the Behavior Specifications above.
- [ ] Submitting creates a `membership_requests` row via a user-
      authenticated API route (not a direct client insert against
      `user_settings`).
- [ ] Admin UI: a new "Membership requests" view (e.g. under `/admin`,
      alongside the existing `/admin/organization`/`/admin/boards` pages)
      lists pending requests with the requester and requested chapter, and
      lets an admin approve (writing `is_cfd_member`, `chapter_id`,
      `membership_date` on `user_settings` through the existing admin API
      path) or reject (with an optional reason).
- [ ] Approving/rejecting is idempotent against a request that's already
      resolved (clear error, not a silent no-op or duplicate write).
- [ ] `pnpm lint && pnpm type-check && pnpm test` pass after the migration,
      API routes, and UI changes.

## Todos
- [ ] Migration: `membership_requests` table + RLS + partial unique index
      on pending-per-user (@earlrodson, est 2h)
- [ ] API route: `POST /api/profile/membership-request` (user-
      authenticated, creates a pending request, rejects if one already
      pending) (@earlrodson, est 2h)
- [ ] API route(s) under `app/api/admin/`: list pending requests, approve
      (writes `user_settings` via existing admin path), reject
      (@earlrodson, est 3h)
- [ ] `ProfileEditor.tsx`: "Be a CFD Member" button + nearest-chapter
      confirmation UI + "Request pending" state (@earlrodson, est 3h)
- [ ] Admin UI: "Membership requests" list/approve/reject page, registered
      in `ADMIN_TABS` (@earlrodson, est 3h)
- [ ] Tests: duplicate-pending rejection, approve/reject write paths,
      idempotency on already-resolved requests (@earlrodson, est 1h)

## Daily log
- 2026-09-06 (@earlrodson, 0h): Filed after user asked whether a
  find-nearest-chapter + "Be a CFD Member" profile flow is possible with
  the current setup. Confirmed `chapters`/`is_cfd_member`/`chapter_id`
  already exist but `user_settings` membership fields are admin-only-write
  by trigger (see [[org-structure-boards-officers]]), so this feature is
  designed as a request/approval flow rather than a direct self-service
  toggle, and depends on [[user-address-nearest-chapter-lookup]] for the
  geocoding/distance capability rather than duplicating it.

## Decisions & risks
- Deliberately does not loosen the admin-only-write trigger on
  `user_settings` membership fields — that restriction was a specific,
  confirmed decision in [[org-structure-boards-officers]] to prevent
  self-escalation. This feature routes around it with a separate
  user-writable `membership_requests` table instead of proposing to change
  that trigger.
- Users can select a chapter other than the nearest suggestion (e.g. they
  attend a chapter that isn't geographically closest) — the nearest-chapter
  list is a suggestion, not an enforced constraint on which chapter they
  can request.
- Risk: this feature is blocked on [[user-address-nearest-chapter-lookup]]
  landing first (geocoding + nearest-chapter API) — sequence accordingly.
- Risk: no notification system currently exists for "your request was
  approved/rejected" — out of scope here; the user finds out by revisiting
  their account page and seeing the button/state change, unless a
  notification enabler is filed separately.

## Links
- PR:
- Branch:
