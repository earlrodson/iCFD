#!/usr/bin/env bun
/**
 * Finds scripture references cited in a topic's answer_full/objections text
 * (per language) that are missing from that language's `scripture` array.
 *
 * Default mode is read-only — prints candidates with surrounding context so
 * a human/Claude can judge `stance` (objection vs supporting) before editing
 * the seed file by hand and pushing with tools/seed-topics.ts.
 *
 * --apply mode auto-merges: converts any bare-string scripture[] entries to
 * {reference, stance} objects, and appends missing refs found in the text,
 * classifying stance by field (cited inside objections[i].objection =>
 * "objection", everything else => "supporting"; a ref cited in both gets
 * "objection", since that's its primary rhetorical role as a proof-text).
 * Same-book/chapter verse-range subsets of an existing entry are treated as
 * duplicates and skipped (e.g. a bare "Mat. 16:18" hit when "Mat. 16:18-19"
 * already covers it) — this only catches same-format duplicates; a
 * differently-spelled/abbreviated citation of the same verse (cross-format,
 * e.g. "Dan. 2:44" vs "Daniel 2:44") is NOT deduped and may still get added
 * as a near-duplicate entry. Always spot-check --apply output before pushing.
 *
 * Usage: bun tools/audit-scripture-refs.ts <topic_id> [--apply]
 */
import { join } from 'path'
import { readFileSync, writeFileSync } from 'fs'

const ROOT = join(import.meta.dir, '..')
const seedDir = join(ROOT, 'content', 'topics', 'seed')

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const topicId = args.find((a) => !a.startsWith('--'))
if (!topicId) {
  console.error('Usage: bun tools/audit-scripture-refs.ts <topic_id> [--apply]')
  process.exit(1)
}

const filePath = join(seedDir, `${topicId}.json`)
const raw = readFileSync(filePath, 'utf8')
const data = JSON.parse(raw)

// Book token: optional leading "1/2/3 ", word chars/dots, then chapter:verse
// (with optional -verse / –verse / , verse-verse tails).
const REF_RE = /(?:[1-3]\s)?[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ.]*\.?\s\d{1,3}:\d{1,3}(?:[-–]\d{1,3})?(?:,\s?\d{1,3}(?:[-–]\d{1,3})?)*/g

function normalize(ref: string): string {
  return ref.replace(/\s+/g, ' ').replace(/–/g, '-').trim()
}

// Coarse key for same-format subset dedup: "book chapter:firstVerse"
function coarseKey(ref: string): string {
  const m = normalize(ref).match(/^(.*?)\s(\d{1,3}):(\d{1,3})/)
  if (!m) return normalize(ref).toLowerCase()
  return `${m[1].toLowerCase()} ${m[2]}:${m[3]}`
}

type Entry = { reference: string; stance: 'supporting' | 'objection' }

interface TranslationFields {
  scripture?: unknown[]
  answer_full?: string
  objections?: { objection?: string; response?: string }[]
}

for (const [lang, fields] of Object.entries(data.translations as Record<string, TranslationFields>)) {
  const existingRaw: unknown[] = fields.scripture ?? []
  const wasBareString = existingRaw.some((e) => typeof e === 'string')

  // Scan every quoted ref in the text (regardless of whether it's already in
  // scripture[]) so existing bare-string entries can be classified by field
  // too, not just newly-discovered ones.
  const hitsByNorm = new Map<string, { field: string; context: string }[]>()
  const scan = (text: string, field: string) => {
    for (const m of text.matchAll(REF_RE)) {
      const norm = normalize(m[0])
      const start = Math.max(0, m.index! - 60)
      const context = text.slice(start, m.index! + m[0].length + 20).replace(/\n/g, ' ')
      if (!hitsByNorm.has(norm)) hitsByNorm.set(norm, [])
      hitsByNorm.get(norm)!.push({ field, context })
    }
  }
  scan(fields.answer_full ?? '', 'answer_full')
  for (const [i, obj] of (fields.objections ?? []).entries()) {
    scan(obj.objection ?? '', `objections[${i}].objection`)
    scan(obj.response ?? '', `objections[${i}].response`)
  }
  const classify = (ref: string): Entry['stance'] => {
    const hits = hitsByNorm.get(normalize(ref)) ?? hitsByNorm.get(normalize(coarseKey(ref)))
    return hits?.some((h) => h.field.endsWith('.objection')) ? 'objection' : 'supporting'
  }

  const knownNorm = new Set(existingRaw.map((e) => normalize(typeof e === 'string' ? e : (e as Entry).reference)))
  const found = new Map<string, { field: string; context: string }[]>()
  for (const [norm, hits] of hitsByNorm) {
    if (!knownNorm.has(norm)) found.set(norm, hits)
  }

  if (!apply) {
    console.log(`\n=== ${lang} — ${found.size} candidate ref(s) not in scripture[] ===`)
    for (const [ref, hits] of found) {
      console.log(`  ${ref} [would classify: ${classify(ref)}]`)
      for (const h of hits) console.log(`    [${h.field}] ...${h.context}...`)
    }
    continue
  }

  // --apply: re-classify existing entries (bare strings AND already-object
  // entries — an object entry's prior stance is trusted only as a fallback
  // if the ref can no longer be located in the text) by the same field rule,
  // then append genuinely new refs, skipping same-format range subsets.
  const existing: Entry[] = existingRaw.map((e) => {
    const ref = typeof e === 'string' ? e : (e as Entry).reference
    const priorStance = typeof e === 'string' ? undefined : (e as Entry).stance
    const hits = hitsByNorm.get(normalize(ref))
    const stance: Entry['stance'] = hits?.length
      ? (hits.some((h) => h.field.endsWith('.objection')) ? 'objection' : 'supporting')
      : (priorStance ?? 'supporting')
    return { reference: ref, stance }
  })
  const knownCoarse = new Set(existing.map((e) => coarseKey(e.reference)))

  const additions: Entry[] = []
  let skippedCoarse = 0
  for (const [ref, hits] of found) {
    const ck = coarseKey(ref)
    if (knownCoarse.has(ck)) { skippedCoarse++; continue } // same-format subset of an existing entry
    knownCoarse.add(ck)
    const stance: Entry['stance'] = hits.some((h) => h.field.endsWith('.objection')) ? 'objection' : 'supporting'
    additions.push({ reference: ref, stance })
  }

  const merged = [...existing, ...additions]
  fields.scripture = merged
  console.log(
    `${lang}: ${existing.length} existing${wasBareString ? ' (bare-string, reclassified)' : ' (reclassified)'} + ${additions.length} added, ${skippedCoarse} same-format duplicate(s) skipped -> ${merged.length} total`,
  )
}

if (apply) {
  writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n')
  console.log(`\nWrote ${filePath}`)
}
