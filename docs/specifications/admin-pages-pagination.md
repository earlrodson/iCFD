---
schema_version: 1
id: admin-pages-pagination
title: Paginate unbounded admin page data fetches
type: enabler
status: new
priority: medium
owners: [earlrodson]
estimate_hours: 0
hours_logged: 0
created: 2026-10-10
updated: 2026-10-10
---

## Description
Several admin pages fetch an entire table client-side with no `.range()`/
`.limit()`, then filter/render in React. Worst case is
`app/admin/references` pulling all ~69,835 `scripture_verses` rows (and all
2,865 `ccc_paragraphs`) on every load. Five more pages
(`topics`, `quiz`, `translations`, `presentations`, `testing`) each fetch
the full `topics` table unbounded — 197 rows today, but `topics` is the one
table in this app that grows over time, and the pattern is duplicated five
times. Found during an ad-hoc pagination audit on 2026-10-10 (see Decisions
& risks for the full per-page table).

## Traceability & Technical Intent
- **Outcome / Strategy Alignment:** Admin dashboard stays responsive as
  content tables grow; avoids a page that silently gets slower every time a
  topic/verse/quiz question is added.
- **Technical Intent:** No shared paginated-list/table component exists in
  `components/` — each admin page rolled its own unbounded fetch. Fixing
  this once as a shared pattern avoids five more copies of the same bug.
- **Benefit Hypothesis:**
  - *By implementing:* server-side pagination (`.range()`) plus a shared
    paginated list component/hook for admin pages.
  - *We will improve:* admin page load time and payload size, especially
    `references` (69k rows today) and the `topics`-driven pages as that
    table grows.
  - *As measured by:* initial payload row count per admin page load; page
    load time for `/admin/references`.

## Platform & Operating Context
- **Ecosystem Context:** Supabase/Postgres via `lib/supabase/admin.ts`
  (service-role, bypasses RLS) and `lib/supabase/server.ts`/`client.ts`.
  Affected tables: `scripture_verses` (~69,835), `ccc_paragraphs` (2,865),
  `topics` (~197, growing), `quiz_questions` (growing).
- **Operating Context:** Next.js App Router admin pages, client-rendered
  tables; Vercel deployment, no CDN caching on these authenticated routes.
- **Regulatory Context:** None — admin-only, authenticated routes.

## Behavior Specifications

```gherkin
Scenario: Loading the references admin page
  Given the scripture_verses table has 69,835 rows
  When an admin opens /admin/references
  Then only one page of verses (e.g. 50-100 rows) is fetched initially
  And additional pages load on scroll/pagination control, not upfront

Scenario: Loading a topics-driven admin page
  Given the topics table continues to grow past 197 rows
  When an admin opens /admin/topics, /admin/quiz, /admin/translations,
    /admin/presentations, or /admin/testing
  Then the page fetches a bounded page of topics, not the full table

Scenario: Quiz overview counts
  Given quiz_questions grows unbounded over time
  When /api/admin/quiz computes overview counts
  Then it uses a count-only query (count: 'exact', head: true) instead of
    fetching full rows
```

## Acceptance criteria
- [ ] `app/admin/references` paginates both `scripture_verses` and
      `ccc_paragraphs` server-side (`.range()`), no full-table fetch
- [ ] A shared paginated-list component/hook exists in `components/` and is
      reused by at least the `topics`-fetching admin pages
- [ ] `app/admin/topics`, `quiz`, `translations`, `presentations`, `testing`
      fetch topics in bounded pages via the shared component/hook
- [ ] `/api/admin/quiz` overview counts use a count-only query, not a full
      row fetch
- [ ] No regression in existing admin page functionality (search/filter
      behavior preserved, verified manually per page)

## Todos
- [ ] Paginate `app/admin/references` (scripture_verses + ccc_paragraphs) (@earlrodson, est 3h)
- [ ] Build shared paginated-list component/hook for admin pages (@earlrodson, est 3h)
- [ ] Migrate topics, quiz, translations, presentations, testing pages to shared component (@earlrodson, est 4h)
- [ ] Fix /api/admin/quiz overview counts to use count-only query (@earlrodson, est 1h)

## Daily log
- 2026-10-10 (@earlrodson, 0h): Audited all admin pages for unbounded fetches; filed this enabler with findings.

## Decisions & risks
- Audit findings (2026-10-10), page | table | rows | paginated:
  - `references` | scripture_verses | ~69,835 | NO — critical
  - `references` | ccc_paragraphs | 2,865 | NO
  - `references` | church_father_quotes | 93 | NO (fine, small)
  - `topics` | topics | ~197 | NO
  - `quiz` | topics | ~197 | NO
  - `translations` | topics (en+tl/ceb) | ~197+ | NO
  - `presentations` | topics | ~197 | NO
  - `testing` | topics | ~197 | NO
  - `/api/admin/quiz` | quiz_questions | grows | NO — fetches full rows for counts
  - dashboard, paths, certificates, glossary | small tables | already fine
  - No shared DataTable/pagination component found in `components/` — each
    page implemented its own fetch.
- Risk: some pages filter/search client-side over the full fetched set
  today; paginating server-side may require moving filter logic server-side
  too (e.g. search-as-you-type against a `.range()` query) — scope this per
  page during implementation, not assumed to be a pure drop-in.

## Links
- PR:
- Branch:
