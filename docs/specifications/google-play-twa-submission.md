---
schema_version: 1
id: google-play-twa-submission
title: Google Play submission via Trusted Web Activity (TWA)
type: feature
status: new
priority: medium
owners: [earlrodson]
estimate_hours: 10
hours_logged: 0
created: 2026-10-09
updated: 2026-10-09
---

## Description
Package the existing iCFD PWA as a Trusted Web Activity (TWA) and submit it
to Google Play. The PWA already has a working `public/manifest.json`,
icons, and offline support — no app rewrite is needed. TWA wraps the live
site in a thin Android shell; the web app and its manifest are not modified.
Android project files live in a new top-level `android/` folder, kept
separate from the Next.js app.

## Traceability & Strategic Intent
- **Outcome Alignment:** Distribution reach — make iCFD discoverable to
  Android users who search Google Play rather than a browser.
- **Strategy Intent:** Existing web/PWA users on Android; no new target
  platform or codebase.
- **Execution Intent:** Reuse the deployed PWA as-is via TWA instead of a
  native rewrite or Capacitor/Cordova wrapper.
- **Benefit Hypothesis:**
  - *By implementing:* A Play Store listing backed by the live PWA.
  - *We will improve:* App discoverability and install conversion on Android.
  - *As measured by:* Play Store installs post-launch (no baseline yet).

## Product Context
- **Customer Context:** Android users expecting a Play Store listing;
  current PWA "Add to Home Screen" flow is low-discoverability.
- **Operating Context:** Production domain `icfd.vercel.app` must be live
  and stable before submission — TWA requires Digital Asset Links served
  from that exact origin at request time (not a preview/staging deploy).
- **Ecosystem Context:** Google Play Console (new listing), Bubblewrap CLI
  (Android project generator), Android signing keystore.
- **Regulatory Context:** Google Play Data Safety form (what data iCFD
  collects/shares — Supabase auth, no ad tracking known), standard Play
  content rating questionnaire.

## Behavior Specifications

```gherkin
Scenario: Android user opens the app from Play Store
  Given the app is installed from Google Play
  When the user launches it
  Then it opens full-screen with no browser chrome (verified Digital Asset Links)
  And it loads https://icfd.vercel.app as its content

Scenario: Offline behavior matches the existing PWA
  Given the user has opened the app online at least once
  When the device goes offline
  Then previously visited content still loads (same service worker as the PWA)
```

## Acceptance criteria
- [ ] `android/` TWA project builds a signed release AAB via Bubblewrap
- [ ] `public/.well-known/assetlinks.json` is live on production and verified
      by Google's Statement List tool
- [ ] Launching the installed app shows no browser URL bar (asset link
      verification passing)
- [ ] Release AAB uploaded to Play Console internal testing track and
      installs/launches correctly on a physical or emulated device
- [ ] Play Store listing (title, description, screenshots, icon, feature
      graphic, privacy policy URL, Data Safety form) is complete enough to
      submit for review
- [ ] Existing web PWA (manifest, service worker, browser installs) is
      unaffected — no regression in `pnpm test` / `pnpm test:e2e`

## Todos
- [ ] Confirm `icfd.vercel.app` is the final production domain for this submission (@earlrodson, est 0h)
- [ ] Generate Android signing keystore (upload key) and store it + password outside the repo (@earlrodson, est 1h)
- [ ] Add `public/.well-known/assetlinks.json` with the app's SHA-256 cert fingerprint (@earlrodson, est 1h)
- [ ] Run Bubblewrap `init` against `https://icfd.vercel.app/manifest.json` to scaffold `android/` (@earlrodson, est 1h)
- [ ] Set `applicationId` to `com.icfd.app` and review generated `twa-manifest.json` (icon, colors, package name) (@earlrodson, est 1h)
- [ ] Build and sign a release AAB locally, verify asset links with Google's Statement List tool (@earlrodson, est 1h)
- [ ] Create Google Play Console app listing (title, descriptions, category) (@earlrodson, est 1h)
- [ ] Produce store graphics: icon (512x512), feature graphic (1024x500), at least 2 phone screenshots (@earlrodson, est 2h)
- [x] Write/host a privacy policy page and link it in the Play listing (@earlrodson, est 1h, due 2026-10-09, done 2026-10-09)
- [x] Replace the placeholder contact address in `app/privacy/page.tsx` with a real, monitored email before submission (@earlrodson, est 0h, due 2026-10-09, done 2026-10-09)
- [ ] Complete Play Console Data Safety and content rating questionnaires (@earlrodson, est 1h)
- [ ] Upload AAB to internal testing track, smoke-test install/launch/offline on a real device (@earlrodson, est 1h)
- [ ] Submit for production review (@earlrodson, est 0h)

## Daily log
- 2026-10-09 (@earlrodson, 0h): Spec created; scoped TWA approach (no manifest changes to the existing PWA); captured domain (icfd.vercel.app) and package id (com.icfd.app) decisions.
- 2026-10-09 (@earlrodson, 1h): Added `app/privacy/page.tsx` and a drawer nav link, drafted from an actual data inventory of `drizzle/schema.ts` (auth, favorites/notes/progress, certificates, submissions, page_views analytics, push_subscriptions) rather than generic boilerplate. Lint/type-check clean (pre-existing unrelated lint error in `tools/audit-scripture-refs.ts` not touched here).

## Decisions & risks
- Decision: use TWA (Bubblewrap), not Capacitor/Cordova — iCFD is already a
  fully functional PWA, so a thin wrapper is lower effort and avoids a
  parallel native codebase.
- Decision: `android/` is a new top-level folder, independent of the Next.js
  app; nothing in `public/manifest.json` changes other than the net-new
  `.well-known/assetlinks.json` addition.
- Risk: `icfd.vercel.app` is a Vercel-assigned domain, not a custom domain —
  if a custom domain is adopted later, the asset links host and TWA
  manifest URL must be re-issued (new fingerprint/host binding), and the
  Play listing's "digital asset links" would need re-verification.
- Risk: once published, `applicationId` (`com.icfd.app`) and the upload key
  are permanent for the Play listing's lifetime — confirm both before the
  Bubblewrap init step, not after.
- Resolved: privacy policy added at `app/privacy/page.tsx`, drafted from the
  actual data model (not generic boilerplate) — covers Supabase auth incl.
  Google/Apple sign-in, favorites/notes/progress sync, certificates (name +
  serial), topic submissions, page_views analytics, and push subscriptions.
  Contact address set to `cfdnational1922@gmail.com`.

## Links
- PR:
- Branch:
