#!/usr/bin/env bun
/**
 * Database import stage for presentations — mirrors tools/import-quiz.ts's pattern.
 *
 * Upserts a presentations row with published:false (safety gate, same reasoning as
 * topics'/quiz's published/active:false) — a human/Claude review pass must promote it
 * before it's live. See tools/promote-presentation.ts for that step.
 *
 * Usage: bun tools/import-presentation.ts content/presentations/validated/<topic_id>.json [--dry-run]
 */
import { readFileSync } from 'fs'
import { getSupabaseAdmin } from '../scripts/lib/supabase-admin.mjs'

const [, , inputPath, ...flags] = process.argv
const dryRun = flags.includes('--dry-run')
if (!inputPath) {
  console.error('Usage: bun tools/import-presentation.ts content/presentations/validated/<topic_id>.json [--dry-run]')
  process.exit(1)
}

type Page = { template_id: string; content: Record<string, unknown>; notes?: string; style?: Record<string, unknown>; transition?: string }
type Presentation = { topic_id: string; pages: Page[] }

const presentation = JSON.parse(readFileSync(inputPath, 'utf8')) as Presentation
if (!presentation.topic_id) throw new Error(`${inputPath} has no topic_id`)
if (!Array.isArray(presentation.pages) || presentation.pages.length === 0) {
  throw new Error(`${inputPath} has no non-empty pages array`)
}
presentation.pages.forEach((p, i) => {
  if (!p.template_id) throw new Error(`${inputPath} page ${i} has no template_id`)
  if (typeof p.content !== 'object' || p.content === null || Array.isArray(p.content)) {
    throw new Error(`${inputPath} page ${i} content must be an object`)
  }
  if (p.content.bullets !== undefined && !Array.isArray(p.content.bullets)) {
    throw new Error(`${inputPath} page ${i} content.bullets must be an array of strings`)
  }
})

const supabase = getSupabaseAdmin()

const { data: templates, error: templatesError } = await supabase.from('presentation_templates').select('id')
if (templatesError) throw new Error(`failed to fetch presentation_templates: ${templatesError.message}`)
const knownTemplateIds = new Set((templates ?? []).map((t) => t.id as string))
presentation.pages.forEach((p, i) => {
  if (!knownTemplateIds.has(p.template_id)) {
    throw new Error(`${inputPath} page ${i} references unknown template_id "${p.template_id}"`)
  }
})

console.log(`\nImporting presentation: ${presentation.topic_id} (${presentation.pages.length} pages)${dryRun ? ' (dry run)' : ''}\n`)

const { data: existing } = await supabase.from('presentations').select('topic_id')
  .eq('topic_id', presentation.topic_id).maybeSingle()

if (dryRun) {
  console.log(`  [dry-run] would ${existing ? 'update' : 'insert'} (published:false): ${presentation.topic_id}`)
} else {
  const { error } = await supabase.from('presentations').upsert({
    topic_id: presentation.topic_id,
    pages: presentation.pages,
    published: false,
  })
  if (error) throw new Error(`upsert presentations failed for ${presentation.topic_id}: ${error.message}`)
  console.log(`  ${existing ? 'Updated' : 'Inserted'}: ${presentation.topic_id}`)
}

console.log(`\n✓ Done${dryRun ? ' (dry run — no writes made)' : ''}`)
if (!dryRun) console.log(`  Run: bun tools/promote-presentation.ts ${inputPath}  (to make this live)`)
