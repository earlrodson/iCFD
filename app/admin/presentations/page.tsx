'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Plus, Trash, FloppyDisk, X, MagnifyingGlass,
  Spinner, Presentation, PencilSimple, UploadSimple, Eye, BookmarkSimple,
} from '@phosphor-icons/react'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import StylePanel from '@/components/presentations/StylePanel'
import SectionTreeEditor from '@/components/presentations/SectionTreeEditor'
import ComponentPalette from '@/components/presentations/ComponentPalette'
import {
  addBlock, addSection, applySplit, collectLeaves, defaultLeaf, findParentSplit, getNodeById, newSectionLeafId,
  removeBlock, removeChildFromSplit, setChildSize, updateBlockInLeaf,
} from '@/lib/presentations/sections'
import { isContentComplete } from '@/lib/presentations/validate'
import {
  TRANSITIONS, isSectionLeaf,
  type Block, type BlockKind, type LeafContent, type Page, type PresentationTemplate,
  type SectionLeaf, type SectionNode, type SplitDirection, type Style, type Transition,
} from '@/lib/presentations/types'

interface TopicOption {
  id: string
  title: string
  category: string
}

interface PresentationRow {
  topic_id: string
  pages: Page[]
  published: boolean
  last_updated: string
}

interface Overview {
  topic_id: string
  published: boolean
  last_updated: string
}

function blankPage(): Page {
  return { root: defaultLeaf('section-1'), leaves: {} }
}

function defaultContentFor(kind: BlockKind): LeafContent {
  switch (kind) {
    case 'text': return { kind: 'text', value: '' }
    case 'bullets': return { kind: 'bullets', items: [''] }
    case 'image': return { kind: 'image', url: '' }
    case 'video': return { kind: 'video', url: '' }
    case 'audio': return { kind: 'audio', url: '' }
    case 'quote': return { kind: 'quote', text: '' }
  }
}

function cleanLeafContent(content: LeafContent): LeafContent {
  switch (content.kind) {
    case 'text': return { kind: 'text', value: content.value.trim() }
    case 'bullets': return { kind: 'bullets', items: content.items.map((b) => b.trim()).filter(Boolean) }
    case 'image': return { kind: 'image', url: content.url.trim() }
    case 'video': return { kind: 'video', url: content.url.trim() }
    case 'audio': return { kind: 'audio', url: content.url.trim() }
    case 'quote': return { kind: 'quote', text: content.text.trim(), attribution: content.attribution?.trim() || undefined }
  }
}

function summarizePage(page: Page, template: PresentationTemplate | undefined): { title: string; bullets: string[] } {
  const entries = Object.values(page.leaves).flatMap((l) => Object.values(l.blocks))
  const title = entries
    .map((e) => (e.content.kind === 'text' ? e.content.value : e.content.kind === 'quote' ? e.content.text : undefined))
    .find((v) => v && v.trim())
  const bullets = entries.find((e) => e.content.kind === 'bullets')?.content
  return {
    title: title ?? template?.name ?? (page.template_id || 'Untitled page'),
    bullets: bullets?.kind === 'bullets' ? bullets.items : [],
  }
}

export default function PresentationsAdminPage() {
  const [topics, setTopics] = useState<TopicOption[]>([])
  const [topicQuery, setTopicQuery] = useState('')
  const [selectedTopic, setSelectedTopic] = useState<TopicOption | null>(null)
  const [overview, setOverview] = useState<Overview[]>([])
  const [templates, setTemplates] = useState<PresentationTemplate[]>([])

  const [presentation, setPresentation] = useState<PresentationRow | null>(null)
  const [loading, setLoading] = useState(false)
  const [pages, setPages] = useState<Page[]>([])
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [importText, setImportText] = useState('')
  const [showImport, setShowImport] = useState(false)
  const [selectedLeafKey, setSelectedLeafKey] = useState<string | null>(null)
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null)
  const [uploadingKey, setUploadingKey] = useState<string | null>(null)

  useEffect(() => {
    const supabase = createClient()
    supabase.from('topics').select('id, title, category').eq('lang', 'en').order('title')
      .then(({ data }) => setTopics((data ?? []) as TopicOption[]))
    loadOverview()
    loadTemplates()
  }, [])

  async function loadOverview() {
    const res = await fetch('/api/admin/presentations')
    const data = await res.json()
    if (res.ok) setOverview(Array.isArray(data) ? data : [])
  }

  async function loadTemplates() {
    const res = await fetch('/api/admin/presentation_templates')
    const data = await res.json()
    if (res.ok) setTemplates(Array.isArray(data) ? data : [])
  }

  const templatesById = useMemo(() => {
    const map: Record<string, PresentationTemplate> = {}
    for (const t of templates) map[t.id] = t
    return map
  }, [templates])

  function flash(text: string) {
    setMsg(text)
    setTimeout(() => setMsg(''), 4000)
  }

  const overviewByTopic = useMemo(() => {
    const map: Record<string, Overview> = {}
    for (const o of overview) map[o.topic_id] = o
    return map
  }, [overview])

  const filteredTopics = useMemo(() => {
    if (!topicQuery.trim()) return []
    const q = topicQuery.toLowerCase()
    return topics.filter((t) => t.title.toLowerCase().includes(q) || t.id.includes(q)).slice(0, 20)
  }, [topics, topicQuery])

  // Default list shown before any search — topics that already have a presentation, most
  // recently updated first, so the common case (go edit an existing one) doesn't require typing.
  const topicsWithPresentations = useMemo(() => {
    const topicsById: Record<string, TopicOption> = {}
    for (const t of topics) topicsById[t.id] = t
    return [...overview]
      .sort((a, b) => b.last_updated.localeCompare(a.last_updated))
      .map((o) => ({ overview: o, topic: topicsById[o.topic_id] }))
      .filter((x): x is { overview: Overview; topic: TopicOption } => Boolean(x.topic))
  }, [overview, topics])

  async function selectTopic(t: TopicOption) {
    setSelectedTopic(t)
    setTopicQuery('')
    setEditing(false)
    setError('')
    setShowImport(false)
    setLoading(true)
    const res = await fetch(`/api/admin/presentations?topicId=${encodeURIComponent(t.id)}`)
    const data = await res.json()
    setPresentation(res.ok ? data : null)
    setPages(data?.pages ?? [])
    setLoading(false)
  }

  function startEdit() {
    setPages(presentation?.pages ?? [blankPage()])
    setEditing(true)
    setError('')
  }

  function validatePages(p: Page[]): string | null {
    if (p.length === 0) return 'At least one page is required.'
    for (const page of p) {
      let leavesById
      if (page.template_id) {
        const template = templatesById[page.template_id]
        if (!template) return 'Every page needs a valid, known template.'
        leavesById = collectLeaves(template.root)
      } else if (page.root) {
        leavesById = collectLeaves(page.root)
      } else {
        return 'Every page needs either a template or its own section layout.'
      }
      if (!isContentComplete(leavesById, page.leaves)) return 'A page is missing required content.'
    }
    return null
  }

  function cleanPages(p: Page[]): Page[] {
    return p.map((page) => ({
      ...page,
      leaves: Object.fromEntries(
        Object.entries(page.leaves).map(([leafId, leafEntry]) => [leafId, {
          blocks: Object.fromEntries(
            Object.entries(leafEntry.blocks).map(([blockId, entry]) => [blockId, { ...entry, content: cleanLeafContent(entry.content) }]),
          ),
        }]),
      ),
      notes: page.notes?.trim() || undefined,
    }))
  }

  async function savePages() {
    if (!selectedTopic) return
    const cleaned = cleanPages(pages)
    const invalid = validatePages(cleaned)
    if (invalid) { setError(invalid); return }
    setSaving(true); setError('')
    const method = presentation ? 'PATCH' : 'POST'
    const res = await fetch('/api/admin/presentations', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic_id: selectedTopic.id, pages: cleaned }),
    })
    const data = await res.json()
    if (!res.ok) { setError(data.error); setSaving(false); return }
    await selectTopic(selectedTopic)
    await loadOverview()
    setEditing(false); setSaving(false)
    flash('Presentation saved.')
  }

  async function togglePublished() {
    if (!selectedTopic || !presentation) return
    await fetch('/api/admin/presentations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic_id: selectedTopic.id, published: !presentation.published }),
    })
    await selectTopic(selectedTopic)
    await loadOverview()
  }

  async function deletePresentation() {
    if (!selectedTopic) return
    if (!confirm('Delete this presentation permanently?')) return
    await fetch(`/api/admin/presentations?topicId=${encodeURIComponent(selectedTopic.id)}`, { method: 'DELETE' })
    await selectTopic(selectedTopic)
    await loadOverview()
    flash('Presentation deleted.')
  }

  async function importJson() {
    if (!selectedTopic) return
    let parsed: unknown
    try {
      parsed = JSON.parse(importText)
    } catch {
      setError('Invalid JSON.')
      return
    }
    const p = (parsed as { pages?: unknown })?.pages ?? parsed
    setError('')
    setSaving(true)
    const res = await fetch('/api/admin/presentations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic_id: selectedTopic.id, pages: p }),
    })
    const data = await res.json()
    if (!res.ok) { setError(data.error); setSaving(false); return }
    await selectTopic(selectedTopic)
    await loadOverview()
    setShowImport(false); setImportText(''); setSaving(false)
    flash('Presentation imported.')
  }

  function updatePage(i: number, patch: Partial<Page>) {
    setPages((prev) => prev.map((p, pi) => (pi === i ? { ...p, ...patch } : p)))
  }
  function updatePageRoot(pi: number, updater: (root: SectionNode) => SectionNode) {
    setPages((prev) => prev.map((p, i) => (i === pi && p.root ? { ...p, root: updater(p.root) } : p)))
  }
  function updateBlockContent(pi: number, leafId: string, blockId: string, content: LeafContent) {
    setPages((prev) => prev.map((p, i) => (i === pi
      ? { ...p, leaves: { ...p.leaves, [leafId]: { blocks: { ...p.leaves[leafId]?.blocks, [blockId]: { ...p.leaves[leafId]?.blocks?.[blockId], content } } } } }
      : p)))
  }
  function updateBlockStyle(pi: number, leafId: string, block: Block, style: Style | undefined) {
    setPages((prev) => prev.map((p, i) => (i === pi
      ? {
        ...p,
        leaves: {
          ...p.leaves,
          [leafId]: {
            blocks: {
              ...p.leaves[leafId]?.blocks,
              [block.id]: { content: p.leaves[leafId]?.blocks?.[block.id]?.content ?? defaultContentFor(block.kind), style },
            },
          },
        },
      }
      : p)))
  }
  async function uploadImage(pi: number, leafId: string, blockId: string, file: File) {
    const key = `${pi}:${leafId}:${blockId}`
    setUploadingKey(key)
    const formData = new FormData()
    formData.append('file', file)
    const res = await fetch('/api/admin/presentations/upload-image', { method: 'POST', body: formData })
    const data = await res.json()
    setUploadingKey(null)
    if (!res.ok) { setError(data.error); return }
    updateBlockContent(pi, leafId, blockId, { kind: 'image', url: data.url })
  }
  function addPage() {
    setPages((prev) => [...prev, blankPage()])
  }
  function removePage(pi: number) {
    setPages((prev) => prev.filter((_, i) => i !== pi))
  }

  // --- Structural editing for pages with no template (their own inline `root`) — same tree
  // operations the template editor uses, targeting this page's root instead of a template's.
  function selectPageLeaf(pi: number, leafId: string | null, blockId: string | null) {
    setSelectedLeafKey(leafId ? `${pi}:${leafId}` : null)
    setSelectedBlockId(blockId)
  }
  function onPageSplit(pi: number, leafId: string, direction: SplitDirection, sizes: number[]) {
    // applySplit's first child keeps the original leaf's blocks but under a new id (`${leafId}-0`)
    // — follow this leaf's content over to that id too, or it becomes unreachable in `leaves`.
    const newLeafId = `${leafId}-0`
    setPages((prev) => prev.map((p, i) => {
      if (i !== pi || !p.root) return p
      const newRoot = applySplit(p.root, leafId, direction, sizes)
      if (!p.leaves[leafId]) return { ...p, root: newRoot }
      const { [leafId]: movedContent, ...restLeaves } = p.leaves
      return { ...p, root: newRoot, leaves: { ...restLeaves, [newLeafId]: movedContent } }
    }))
    selectPageLeaf(pi, newLeafId, null)
  }
  function onPageAddSection(pi: number) {
    // addSection only renames an id when the root is still a single leaf (it splits that leaf into
    // two, keeping the original content on `${root.id}-0`) — adding to an existing split renames
    // nothing. Follow the content over in the single-leaf case, same as onPageSplit above.
    setPages((prev) => prev.map((p, i) => {
      if (i !== pi || !p.root) return p
      const wasLeaf = isSectionLeaf(p.root)
      const oldLeafId = p.root.id
      const newRoot = addSection(p.root)
      if (!wasLeaf || !p.leaves[oldLeafId]) return { ...p, root: newRoot }
      const { [oldLeafId]: movedContent, ...restLeaves } = p.leaves
      return { ...p, root: newRoot, leaves: { ...restLeaves, [`${oldLeafId}-0`]: movedContent } }
    }))
    selectPageLeaf(pi, null, null)
  }
  function onPageRemoveSection(pi: number, parentSplitId: string, leafId: string) {
    // When this removal collapses the split down to its one remaining sibling, that sibling is
    // promoted and renamed to `parentSplitId` (see removeChildFromSplit) — follow its content
    // over to the new id too, or it becomes unreachable in `leaves` under the old one.
    setPages((prev) => prev.map((p, i) => {
      if (i !== pi || !p.root) return p
      const parent = getNodeById(p.root, parentSplitId)
      const survivor = parent && !isSectionLeaf(parent) && parent.children.length === 2
        ? parent.children.find((c) => c.node.id !== leafId)?.node.id
        : undefined
      const newRoot = removeChildFromSplit(p.root, parentSplitId, leafId)
      if (!survivor || survivor === parentSplitId || !p.leaves[survivor]) return { ...p, root: newRoot }
      const { [survivor]: movedContent, ...restLeaves } = p.leaves
      return { ...p, root: newRoot, leaves: { ...restLeaves, [parentSplitId]: movedContent } }
    }))
    selectPageLeaf(pi, null, null)
  }
  function onPageResize(pi: number, parentSplitId: string, leafId: string, size: number) {
    updatePageRoot(pi, (root) => setChildSize(root, parentSplitId, leafId, size))
  }
  function onPageResizeLinked(pi: number, parentSplitId: string, leafId: string, siblingId: string, size: number) {
    updatePageRoot(pi, (root) => setChildSize(setChildSize(root, parentSplitId, leafId, size), parentSplitId, siblingId, 100 - size))
  }
  function onPageUpdateBlockMeta(pi: number, leafId: string, blockId: string, patch: Partial<Block>) {
    updatePageRoot(pi, (root) => updateBlockInLeaf(root, leafId, blockId, patch))
  }
  function onPageDropBlock(pi: number, leafId: string, kind: BlockKind) {
    updatePageRoot(pi, (root) => addBlock(root, leafId, kind))
  }
  function onPageDropNewSection(pi: number, kind: BlockKind) {
    setPages((prev) => prev.map((p, i) => {
      if (i !== pi || !p.root) return p
      const newLeafId = newSectionLeafId(p.root)
      const afterRoot = addSection(p.root)
      const blockId = collectLeaves(afterRoot).get(newLeafId)!.blocks[0].id
      selectPageLeaf(pi, newLeafId, null)
      return { ...p, root: updateBlockInLeaf(afterRoot, newLeafId, blockId, { kind }) }
    }))
  }
  function onPageRemoveBlock(pi: number, leafId: string, blockId: string) {
    updatePageRoot(pi, (root) => removeBlock(root, leafId, blockId))
  }

  async function saveAsTemplate(pi: number) {
    const page = pages[pi]
    if (!page.root) return
    const name = prompt('Name this template:')
    if (!name?.trim()) return
    setError('')
    const res = await fetch('/api/admin/presentation_templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim(), root: page.root }),
    })
    const data = await res.json()
    if (!res.ok) { setError(data.error); return }
    await loadTemplates()
    flash(`Saved as template "${data.name}".`)
  }

  function renderBlockEditor(pi: number, leafId: string, block: Block) {
    const page = pages[pi]
    const entry = page.leaves[leafId]?.blocks?.[block.id]
    const content = entry?.content ?? defaultContentFor(block.kind)

    return (
      <div className="space-y-2">
        {content.kind === 'text' && (
          <textarea
            value={content.value}
            onChange={(e) => updateBlockContent(pi, leafId, block.id, { kind: 'text', value: e.target.value })}
            placeholder="Text"
            rows={3}
            className="field resize-y"
          />
        )}

        {content.kind === 'bullets' && (
          <div className="space-y-1.5">
            {(content.items.length > 0 ? content.items : ['']).map((b, bi) => (
              <div key={bi} className="flex items-center gap-2">
                <input
                  value={b}
                  onChange={(e) => updateBlockContent(pi, leafId, block.id, {
                    kind: 'bullets',
                    items: (content.items.length > 0 ? content.items : ['']).map((x, i) => (i === bi ? e.target.value : x)),
                  })}
                  placeholder={`Bullet ${bi + 1}`}
                  className="field flex-1"
                />
                {content.items.length > 1 && (
                  <button
                    onClick={() => updateBlockContent(pi, leafId, block.id, { kind: 'bullets', items: content.items.filter((_, i) => i !== bi) })}
                    className="icon-btn hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20 shrink-0"
                    title="Remove bullet"
                  >
                    <X weight="light" size={14} />
                  </button>
                )}
              </div>
            ))}
            <button
              onClick={() => updateBlockContent(pi, leafId, block.id, { kind: 'bullets', items: [...(content.items.length > 0 ? content.items : ['']), ''] })}
              className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <Plus weight="bold" size={12} /> Add bullet
            </button>
          </div>
        )}

        {content.kind === 'image' && (
          <div className="space-y-2">
            <input
              value={content.url}
              onChange={(e) => updateBlockContent(pi, leafId, block.id, { kind: 'image', url: e.target.value })}
              placeholder="Image URL"
              className="field"
            />
            <div className="flex items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-border px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary transition-colors">
                {uploadingKey === `${pi}:${leafId}:${block.id}` ? (
                  <Spinner weight="light" size={13} className="animate-spin" />
                ) : (
                  <UploadSimple weight="light" size={13} />
                )}
                {uploadingKey === `${pi}:${leafId}:${block.id}` ? 'Uploading…' : 'Upload image'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) uploadImage(pi, leafId, block.id, file)
                    e.target.value = ''
                  }}
                />
              </label>
              {content.url && (
                // eslint-disable-next-line @next/next/no-img-element -- arbitrary admin-authored URL, not a static/optimizable asset
                <img src={content.url} alt="" className="h-10 w-10 rounded-lg border border-border object-cover" />
              )}
            </div>
          </div>
        )}

        {content.kind === 'video' && (
          <input
            value={content.url}
            onChange={(e) => updateBlockContent(pi, leafId, block.id, { kind: 'video', url: e.target.value })}
            placeholder="Video URL"
            className="field"
          />
        )}

        {content.kind === 'audio' && (
          <input
            value={content.url}
            onChange={(e) => updateBlockContent(pi, leafId, block.id, { kind: 'audio', url: e.target.value })}
            placeholder="Audio URL"
            className="field"
          />
        )}

        {content.kind === 'quote' && (
          <>
            <textarea
              value={content.text}
              onChange={(e) => updateBlockContent(pi, leafId, block.id, { kind: 'quote', text: e.target.value, attribution: content.attribution })}
              placeholder="Quote"
              rows={2}
              className="field resize-y"
            />
            <input
              value={content.attribution ?? ''}
              onChange={(e) => updateBlockContent(pi, leafId, block.id, { kind: 'quote', text: content.text, attribution: e.target.value })}
              placeholder="Attribution"
              className="field"
            />
          </>
        )}

        <StylePanel
          value={entry?.style ?? {}}
          inheritedFrom={block.default_style}
          onChange={(s) => updateBlockStyle(pi, leafId, block, Object.keys(s).length > 0 ? s : undefined)}
        />
      </div>
    )
  }

  // Template-bound pages: clicking a component shows just its own content editor (no structural
  // controls — structure comes from the template, fixed across every page that uses it).
  // Blank pages (their own inline root): clicking the section chip shows structural controls only
  // (size/split/remove-section); clicking a component shows just that component's required toggle
  // + content editor. Never both, never every component in the section at once.
  function renderPageToolbar(pi: number, leafId: string, leaf: SectionLeaf, blockId: string | null) {
    const page = pages[pi]
    const isBlank = !page.template_id

    if (blockId) {
      const block = leaf.blocks.find((b) => b.id === blockId)
      if (!block) return null
      return (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">{block.kind}</span>
            {isBlank && (
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={block.required}
                  onChange={(e) => onPageUpdateBlockMeta(pi, leafId, block.id, { required: e.target.checked })}
                />
                Required
              </label>
            )}
            {isBlank && (leaf.blocks.length > 1 ? (
              <button
                onClick={() => {
                  if (!confirm('Remove this component?')) return
                  onPageRemoveBlock(pi, leafId, block.id); selectPageLeaf(pi, leafId, null)
                }}
                className="ml-auto flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-medium text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20"
                title="Remove this component"
              >
                <X weight="light" size={12} /> Remove
              </button>
            ) : (
              (() => {
                const parentSplit = findParentSplit(page.root!, leafId)
                return parentSplit && (
                  <button
                    onClick={() => { if (confirm('Remove this section?')) onPageRemoveSection(pi, parentSplit.id, leafId) }}
                    className="ml-auto flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-medium text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20"
                    title="This is the only component in the section — remove the whole section instead"
                  >
                    <X weight="light" size={12} /> Remove section
                  </button>
                )
              })()
            ))}
          </div>
          {renderBlockEditor(pi, leafId, block)}
        </div>
      )
    }

    if (!isBlank) {
      return <p className="text-[11px] text-muted-foreground">Click a component to edit it.</p>
    }

    const root = page.root!
    const parentSplit = findParentSplit(root, leafId)
    const total = parentSplit?.children.reduce((sum, c) => sum + c.size, 0) ?? null
    const mySize = parentSplit?.children.find((c) => c.node.id === leafId)?.size

    return (
      <div className="space-y-2.5">
        {parentSplit && mySize !== undefined ? (
          parentSplit.children.length === 2 ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Size</span>
                <span>{mySize}% / {100 - mySize}%</span>
              </div>
              <input
                type="range"
                min={1}
                max={99}
                value={mySize}
                onChange={(e) => {
                  const siblingId = parentSplit.children.find((c) => c.node.id !== leafId)!.node.id
                  onPageResizeLinked(pi, parentSplit.id, leafId, siblingId, Number(e.target.value))
                }}
                className="w-full"
              />
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <label className="shrink-0 text-xs text-muted-foreground">Size</label>
              <input
                type="number"
                min={1}
                max={100}
                value={mySize}
                onChange={(e) => onPageResize(pi, parentSplit.id, leafId, Number(e.target.value) || 0)}
                className="field w-16 text-xs"
              />
              <span className="text-xs text-muted-foreground">%</span>
              <span className={cn('ml-auto text-[11px] font-medium', total === 100 ? 'text-muted-foreground' : 'text-red-600')}>
                total: {total}%
              </span>
            </div>
          )
        ) : (
          <p className="text-[11px] text-muted-foreground">Fills the whole page.</p>
        )}

        <p className="text-[11px] text-muted-foreground border-t border-border pt-2">
          Click a component to edit it, or drag one from the sidebar to add another.
        </p>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
          <button
            onClick={() => onPageSplit(pi, leafId, 'row', [50, 50])}
            className="rounded-lg border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary transition-colors"
          >
            Split ↔
          </button>
          <button
            onClick={() => onPageSplit(pi, leafId, 'column', [50, 50])}
            className="rounded-lg border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary transition-colors"
          >
            Split ↕
          </button>
          <button
            onClick={() => onPageAddSection(pi)}
            className="rounded-lg border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary transition-colors"
          >
            + Section
          </button>
          {parentSplit && (
            <button
              onClick={() => { if (confirm('Remove this section?')) onPageRemoveSection(pi, parentSplit.id, leafId) }}
              title="Remove this section — its sibling(s) expand to fill the space"
              className="rounded-lg border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:border-red-400 hover:text-red-600 transition-colors"
            >
              Remove
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="sticky top-[57px] z-30 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
          <Presentation weight="light" size={20} className="text-muted-foreground shrink-0" />
          <h1 className="text-base font-bold text-foreground shrink-0">Presentations</h1>
          {selectedTopic && (
            <span className="truncate text-sm text-muted-foreground">— {selectedTopic.title}</span>
          )}
        </div>
      </div>

      <div className={cn('mx-auto px-4 pt-6 space-y-4', editing ? 'max-w-5xl' : 'max-w-3xl')}>
        <div className="relative">
          <MagnifyingGlass weight="light" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            value={topicQuery}
            onChange={(e) => setTopicQuery(e.target.value)}
            placeholder="Search a topic to manage its presentation…"
            className="field pl-9"
          />
          {filteredTopics.length > 0 && (
            <div className="absolute z-20 mt-1 w-full max-h-72 overflow-y-auto rounded-xl border border-border bg-card shadow-lg">
              {filteredTopics.map((t) => (
                <button
                  key={t.id}
                  onClick={() => selectTopic(t)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted transition-colors"
                >
                  <span className="truncate text-foreground">{t.title}</span>
                  {overviewByTopic[t.id] && (
                    <span className={cn(
                      'ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                      overviewByTopic[t.id].published
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                        : 'bg-muted text-muted-foreground',
                    )}>
                      {overviewByTopic[t.id].published ? 'published' : 'draft'}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {!selectedTopic && !topicQuery.trim() && (
          topicsWithPresentations.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Topics with a presentation</p>
              <ul className="space-y-1.5">
                {topicsWithPresentations.map(({ overview: o, topic }) => (
                  <li key={topic.id}>
                    <button
                      onClick={() => selectTopic(topic)}
                      className="flex w-full items-center gap-2 rounded-xl border border-border px-3 py-2 text-left text-sm text-foreground hover:border-primary/40 transition-colors"
                    >
                      <span className="truncate">{topic.title}</span>
                      <span className={cn(
                        'ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                        o.published
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : 'bg-muted text-muted-foreground',
                      )}>
                        {o.published ? 'published' : 'draft'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No presentations yet — search for a topic above to create one.
            </p>
          )
        )}

        {msg && (
          <p className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400">{msg}</p>
        )}

        {selectedTopic && (
          <>
            {error && (
              <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-400">{error}</p>
            )}

            {loading ? (
              <div className="flex justify-center py-12">
                <Spinner weight="light" size={28} className="animate-spin text-muted-foreground" />
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    {presentation ? (
                      <span className={cn(
                        'rounded-full px-2.5 py-1 text-xs font-semibold',
                        presentation.published
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : 'bg-muted text-muted-foreground',
                      )}>
                        {presentation.published ? 'Published' : 'Draft'}
                      </span>
                    ) : (
                      <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">No presentation yet</span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {presentation && (
                      <Link
                        href={`/presentations/${selectedTopic.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                      >
                        <Eye weight="light" size={13} /> View
                      </Link>
                    )}
                    {presentation && (
                      <button
                        onClick={togglePublished}
                        className="rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                      >
                        {presentation.published ? 'Unpublish' : 'Publish'}
                      </button>
                    )}
                    <button
                      onClick={() => setShowImport((v) => !v)}
                      className="flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                    >
                      <UploadSimple weight="light" size={13} /> Import JSON
                    </button>
                    {presentation && !editing && (
                      <button
                        onClick={deletePresentation}
                        className="flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:border-red-400 hover:text-red-600 transition-colors"
                      >
                        <Trash weight="light" size={13} /> Delete
                      </button>
                    )}
                    {!editing && (
                      <button
                        onClick={startEdit}
                        className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                      >
                        <PencilSimple weight="light" size={15} /> {presentation ? 'Edit' : 'Create'}
                      </button>
                    )}
                  </div>
                </div>

                {showImport && (
                  <div className="rounded-2xl border-2 border-primary/40 bg-card p-4 space-y-3 shadow-sm">
                    <textarea
                      value={importText}
                      onChange={(e) => setImportText(e.target.value)}
                      rows={6}
                      placeholder='{"pages": [{"template_id": "...", "leaves": {"header": {"blocks": {"header": {"content": {"kind": "text", "value": "..."}}}}}}]}'
                      className="field resize-y font-mono text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={importJson}
                        disabled={saving}
                        className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 transition-colors"
                      >
                        {saving ? <Spinner weight="light" size={15} className="animate-spin" /> : <UploadSimple weight="light" size={15} />}
                        Import
                      </button>
                      <button onClick={() => setShowImport(false)} className="text-sm text-muted-foreground hover:text-foreground transition-colors px-2">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {editing ? (
                  <div className={cn('grid grid-cols-1 gap-4', 'md:grid-cols-[1fr_220px]')}>
                    <div className="space-y-3">
                      {pages.map((page, pi) => {
                        const template = page.template_id ? templatesById[page.template_id] : undefined
                        const isBlank = !page.template_id
                        return (
                          <div key={pi} className="rounded-2xl border border-border bg-card p-4 space-y-3 shadow-sm">
                            <div className="flex items-center gap-2">
                              <span className="shrink-0 rounded-lg bg-primary/10 px-2 py-0.5 text-xs font-mono font-semibold text-primary">{pi + 1}</span>
                              <select
                                value={page.template_id ?? ''}
                                onChange={(e) => {
                                  const templateId = e.target.value
                                  if (templateId) {
                                    updatePage(pi, { template_id: templateId, root: undefined, leaves: {} })
                                  } else {
                                    updatePage(pi, { template_id: undefined, root: defaultLeaf(`page-${pi}-section-1`), leaves: {} })
                                  }
                                }}
                                className="field flex-1"
                              >
                                <option value="">Blank (no template)</option>
                                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                              </select>
                              <select
                                value={page.transition ?? 'none'}
                                onChange={(e) => updatePage(pi, { transition: e.target.value as Transition })}
                                className="field w-28 shrink-0 text-xs"
                                title="Transition"
                              >
                                {TRANSITIONS.map((t) => <option key={t} value={t}>{t}</option>)}
                              </select>
                              {isBlank && (
                                <button
                                  onClick={() => saveAsTemplate(pi)}
                                  className="icon-btn shrink-0"
                                  title="Save this page's layout as a reusable template"
                                >
                                  <BookmarkSimple weight="light" size={14} />
                                </button>
                              )}
                              <button onClick={() => removePage(pi)} className="icon-btn hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20 shrink-0" title="Remove page">
                                <Trash weight="light" size={14} />
                              </button>
                            </div>

                            {template || page.root ? (
                              <SectionTreeEditor
                                template={template ?? { root: page.root! }}
                                page={page}
                                selectedLeafId={selectedLeafKey?.startsWith(`${pi}:`) ? selectedLeafKey.slice(`${pi}:`.length) : null}
                                selectedBlockId={selectedLeafKey?.startsWith(`${pi}:`) ? selectedBlockId : null}
                                onSelect={(leafId, blockId) => selectPageLeaf(pi, leafId, blockId)}
                                renderToolbar={(leafId, leaf, blockId) => renderPageToolbar(pi, leafId, leaf, blockId)}
                                onDropBlock={isBlank ? (leafId, kind) => onPageDropBlock(pi, leafId, kind) : undefined}
                                onDropNewSection={isBlank ? (kind) => onPageDropNewSection(pi, kind) : undefined}
                              />
                            ) : (
                              <p className="pl-8 text-xs text-muted-foreground">Select a template above.</p>
                            )}

                            <textarea
                              value={page.notes ?? ''}
                              onChange={(e) => updatePage(pi, { notes: e.target.value })}
                              placeholder="Speaker notes (never shown to the audience)"
                              rows={2}
                              className="field resize-y text-xs"
                            />
                          </div>
                        )
                      })}
                      <button
                        onClick={addPage}
                        className="flex items-center gap-1.5 rounded-xl border border-dashed border-border px-4 py-2.5 text-sm font-medium text-muted-foreground hover:border-primary hover:text-primary transition-colors w-full justify-center"
                      >
                        <Plus weight="bold" size={15} /> Add page
                      </button>
                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={savePages}
                          disabled={saving}
                          className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 transition-colors"
                        >
                          {saving ? <Spinner weight="light" size={15} className="animate-spin" /> : <FloppyDisk weight="fill" size={15} />}
                          {saving ? 'Saving…' : 'Save'}
                        </button>
                        <button onClick={() => { setEditing(false); setError('') }} className="text-sm text-muted-foreground hover:text-foreground transition-colors px-2">
                          Cancel
                        </button>
                      </div>
                    </div>
                    <div className="sticky top-[120px] self-start">
                      <ComponentPalette />
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        Drag onto a &quot;Blank (no template)&quot; page&apos;s sections — pages using a template follow that template&apos;s fixed layout.
                      </p>
                    </div>
                  </div>
                ) : presentation ? (
                  <div className="space-y-2">
                    {presentation.pages.map((page, pi) => {
                      const { title, bullets } = summarizePage(page, page.template_id ? templatesById[page.template_id] : undefined)
                      return (
                        <div key={pi} className="rounded-2xl border border-border bg-card p-4">
                          <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                            <span className="shrink-0 rounded-lg bg-primary/10 px-2 py-0.5 text-xs font-mono font-semibold text-primary">{pi + 1}</span>
                            {title}
                          </p>
                          {bullets.length > 0 && (
                            <ul className="mt-2 space-y-1 pl-8 text-sm text-muted-foreground list-disc">
                              {bullets.map((b, bi) => <li key={bi}>{b}</li>)}
                            </ul>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="py-8 text-center text-sm text-muted-foreground">No presentation for this topic yet.</p>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
