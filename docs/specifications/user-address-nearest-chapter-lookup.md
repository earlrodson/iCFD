---
schema_version: 1
id: user-address-nearest-chapter-lookup
title: Geocode user address and compute nearest chapter(s)
type: enabler
status: new
priority: medium
owners: [earlrodson]
estimate_hours: 10
hours_logged: 0
created: 2026-09-06
updated: 2026-09-06
relates_to: [org-structure-boards-officers]
---

## Description
`user_settings.location` is a free-text field with no coordinates, and
`chapters` has `lat`/`lng` but nothing ever queries against them (confirmed
2026-09-06: no PostGIS, `earthdistance`, or haversine code anywhere in the
repo). To let a user find their closest chapter, the address they enter
needs to be geocoded into coordinates, and a distance query needs to exist
against `chapters`. This enabler builds that capability in isolation so
[[cfd-membership-request-flow]] (and any future "chapters near me" UI) can
consume it without re-solving geocoding or distance math.

## Traceability & Technical Intent
- **Outcome / Strategy Alignment:** Unlocks self-service chapter discovery
  and the membership request flow — currently a user has no way to know
  which chapter is theirs beyond word of mouth.
- **Technical Intent:** Bridge the gap between a free-text address and the
  existing `chapters.lat`/`chapters.lng` columns, which have been populated
  in the schema since [[org-structure-boards-officers]] but never consumed.
- **Benefit Hypothesis:**
  - *By implementing:* An address-to-coordinates geocoding call plus a
    nearest-chapter query/API endpoint.
  - *We will improve:* Any feature that needs "chapters near this user" —
    starting with membership requests — gets a single reusable capability
    instead of one-off implementations.
  - *As measured by:* Nearest-chapter results returned in under 1s for a
    geocoded address, at current chapter counts (dozens, not thousands).

## Platform & Operating Context
- **Ecosystem Context:** Needs an external geocoding provider (address text
  -> lat/lng). No provider is currently integrated in this project — before
  wiring one up, follow the Vercel Marketplace skill's discovery flow rather
  than hardcoding a specific SDK; provider choice is intentionally left open
  here (see Decisions & risks). Consumes existing `chapters.lat`/`lng`
  (`drizzle/schema.ts`, `doublePrecision`, populated per
  [[org-structure-boards-officers]]).
- **Operating Context:** Supabase Postgres. Chapter count is small (dozens),
  so a full haversine scan over all chapters (in SQL or in the API route) is
  sufficient — no PostGIS/`earthdistance` extension needed at this scale.
  Runs as a Vercel Function (Fluid Compute, Node.js runtime); no edge
  runtime needed since geocoding is a simple outbound HTTPS call.
- **Regulatory Context:** Storing a user's geocoded home coordinates is
  more sensitive than the free-text `location` field it augments — scope
  the new column(s) as user-visible-only (RLS: user can read/write their
  own row, no open SELECT to other users), consistent with how
  `user_settings` already isolates other personal fields.

## Behavior Specifications

```gherkin
Scenario: User's address is geocoded on save
  Given a user enters "123 Main St, Springfield, IL" as their address
  When the address is saved to their profile
  Then it is geocoded to a lat/lng pair
  And the coordinates are stored alongside the address text

Scenario: Geocoding fails or address is ambiguous
  Given a user enters an address that the geocoding provider cannot resolve
  When the save is attempted
  Then the address text is still saved
  And no lat/lng is stored
  And the user sees a clear message that a nearest-chapter lookup is not
    yet available for their address

Scenario: Nearest chapters are computed
  Given a user has a geocoded lat/lng on their profile
  When the nearest-chapter lookup runs
  Then chapters are returned ordered by distance ascending
  And each result includes the chapter's name, diocese, and distance

Scenario: No chapters exist yet
  Given no rows exist in `chapters`
  When the nearest-chapter lookup runs
  Then an empty result is returned
  And the caller can distinguish this from a geocoding failure
```

## Acceptance criteria
- [ ] A geocoding provider is selected via the Vercel Marketplace discovery
      flow (not hardcoded ahead of time) and provisioned with an API key
      stored as an env var, never client-exposed.
- [ ] `user_settings` gains nullable `lat`/`lng` columns (or an equivalent
      normalized location table, decided during implementation) alongside
      the existing free-text `location` column, which is left in place.
- [ ] Saving a profile address triggers a server-side geocode call; the
      address text always saves even if geocoding fails or is skipped
      (rate-limited/provider error), per the Behavior Specifications above.
- [ ] A nearest-chapter function/query exists (haversine distance against
      `chapters.lat`/`lng`) exposed via an API route, returning chapters
      ordered by distance with distance included in the response.
- [ ] The nearest-chapter API route requires an authenticated session
      (reads the caller's own geocoded location; does not accept an
      arbitrary lat/lng from the client to look up someone else's
      location-based results at will beyond what any signed-in user could
      already compute from public chapter data).
- [ ] RLS on any new `user_settings` columns follows the existing
      self-row-only pattern; no open SELECT of another user's coordinates.
- [ ] `pnpm lint && pnpm type-check && pnpm test` pass after the migration
      and API route are added.

## Todos
- [ ] Run the Vercel Marketplace discovery flow to pick a geocoding
      provider and provision it (@earlrodson, est 1h)
- [ ] Migration: add nullable `lat double precision`, `lng double
      precision` columns to `user_settings` (@earlrodson, est 1h)
- [ ] Server-side geocode helper called from the existing profile save API
      route, with graceful fallback per the Behavior Specifications
      (@earlrodson, est 3h)
- [ ] `lib/`: haversine distance helper + nearest-chapter query function
      (@earlrodson, est 2h)
- [ ] API route: `GET /api/profile/nearest-chapters` (or similar) returning
      chapters ordered by distance for the current user (@earlrodson, est
      2h)
- [ ] Tests: geocode-fallback behavior, distance ordering, empty-chapters
      case (@earlrodson, est 1h)

## Daily log
- 2026-09-06 (@earlrodson, 0h): Filed after confirming no geocoding or
  distance-query code exists anywhere in the repo, and that
  `chapters.lat`/`lng` (added in [[org-structure-boards-officers]]) is
  currently unused by any query. Split out as its own enabler so
  [[cfd-membership-request-flow]] can consume a single reusable capability
  instead of re-solving geocoding/distance math inline.

## Decisions & risks
- Geocoding provider is deliberately left unselected in this spec — per
  session context, external-service integrations on this project route
  through the Vercel Marketplace discovery flow before a provider is
  recommended or code is written, rather than defaulting to a specific
  SDK ahead of time.
- Haversine-in-SQL/JS was chosen over adding PostGIS/`earthdistance` given
  current chapter counts (dozens) — revisit if chapter count grows into the
  thousands and distance queries become a measurable bottleneck.
- Risk: geocoding providers commonly rate-limit or charge per request;
  geocode-on-save (not geocode-on-every-page-load) keeps call volume tied to
  profile edits rather than every chapter-lookup view.

## Links
- PR:
- Branch:
