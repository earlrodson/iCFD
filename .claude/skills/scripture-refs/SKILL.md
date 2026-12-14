---
name: scripture-refs
description: Audits and fills a topic's scripture[] array against verses actually cited in its answer_full/objections text, and/or labels each entry with a stance (supporting vs objection). Project-scoped to iCFD content/topics/seed/*.json. Use when a topic's Scripture section is missing verses that appear in the essay/objections, or verses aren't labeled as supporting Catholic teaching vs. quoted by an objector. Commands: /scripture-refs <topic_id or title>.
---

# scripture-refs

Two things this task always does, cheaply:

1. **Coverage** — every verse cited in `answer_full` or `objections[].objection`/`objections[].response`
   should appear in that language's `scripture[]` array.
2. **Stance** — each `scripture[]` entry should be an object `{ "reference": "...", "stance": "supporting" | "objection" }`,
   not a bare string. `stance` is decided by *which field* the citation appears in:
   - Cited inside an `objections[].objection` string → `"objection"` (a proof-text the objector leans on).
   - Cited inside `answer_full` or `objections[].response` → `"supporting"` (used to support the Catholic answer).

## Step 1 — Locate the file

If given a title instead of a topic_id, resolve it:
```
grep -rl "<title text>" content/topics/seed/*.json
```

## Step 2 — Run the auditor with --apply (don't hand-edit the JSON)

```
bun tools/audit-scripture-refs.ts <topic_id> --apply
```

This mutates `content/topics/seed/<topic_id>.json` directly, per language:
- Converts bare-string `scripture[]` entries to `{reference, stance}` objects.
- **Re-classifies every entry** (old and new) by locating its reference in the text and checking
  which field it's quoted in: cited inside an `objections[i].objection` string → `"objection"`;
  cited inside `answer_full` or `objections[i].response` (or not found in text at all, as a
  fallback) → `"supporting"`.
- Appends genuinely new references found in the text but missing from `scripture[]`.
- Skips same-book/chapter/first-verse duplicates (e.g. a bare `Mat. 16:18` hit when `scripture[]`
  already has `Mat. 16:18-19`).

Run without `--apply` first if you want to eyeball candidates before writing (prints context
snippets and a `[would classify: ...]` tag per hit, doesn't touch the file).

**Read the tool's summary line, not the raw JSON file**, to sanity-check counts — this is the
token-saving step. Only Read the seed file when spot-checking specific entries.

## Step 3 — Spot check before pushing

`--apply` is a heuristic, not a certainty. Before pushing:
- Validate JSON: `python3 -c "import json; json.load(open('content/topics/seed/<topic_id>.json')); print('valid')"`
- Pull a couple of `"objection"`-stance entries and confirm they're genuinely quoted inside an
  `objections[i].objection` string in the source text, not just coincidentally near one.
- Cross-format duplicates are **not** caught (e.g. `Dan. 2:44` in one language's array vs `Daniel
  2:44` already present under English spelling in another entry) — these are harmless (just an
  extra pointer to the same verse), not worth chasing unless you notice one.

## Step 4 — Push

```
bun tools/seed-topics.ts <topic_id> --dry-run   # confirm which languages actually changed
bun tools/seed-topics.ts <topic_id>             # apply
```

`seed-topics.ts`'s change-detection sorts object keys before comparing (jsonb round-trips through
Postgres with keys reordered) — a `--dry-run` after a real push should report all languages
`unchanged`. If it still reports `differs` after a push you just made, something is actually wrong;
don't assume it's a formatting artifact without checking.

## Known auditor limitations

- Regex-based, best-effort — it can miss unusual citation formats.
- Stance classification trusts whichever field text the reference literally appears in; a verse
  quoted only inside a `response` that itself is *describing* an objector's proof-text (rather than
  the `objection` field quoting it directly) will be misclassified as `"supporting"`. This is rare —
  most seed files put the objector's verse in the `objection` field — but worth a skim on topics
  with heavy objection/response structure (indulgences, divinity-of-christ, sacred-images did have
  real `"objection"` entries; topics whose objections are phrased as plain questions without
  embedded counter-verses will legitimately have zero `"objection"` entries — that's not a bug).
- It does not check whether a reference actually resolves to a row in the live `scripture_verses`
  table — that's a separate, unrelated concern (missing verse text just renders without a quote).
