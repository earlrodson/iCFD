'use client'

import { useEffect, useState } from 'react'
import { Plus, Trash, FloppyDisk, Spinner, Stack, PencilSimple, X } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import StylePanel from '@/components/presentations/StylePanel'
import SectionTreeEditor from '@/components/presentations/SectionTreeEditor'
import ComponentPalette from '@/components/presentations/ComponentPalette'
import { SectionRootDisplay } from '@/components/presentations/SectionDisplay'
import {
  addBlock, addSection, applySplit, collectLeaves, defaultLeaf, findParentSplit, removeBlock,
  removeChildFromSplit, setChildSize, updateBlockInLeaf,
} from '@/lib/presentations/sections'
import {
  type Block, type BlockKind, type PresentationTemplate, type SectionLeaf, type SectionNode, type SplitDirection,
} from '@/lib/presentations/types'

const EMPTY_FORM: { name: string; root: SectionNode } = { name: '', root: defaultLeaf('section-1') }

export default function PresentationTemplatesAdminPage() {
  const [templates, setTemplates] = useState<PresentationTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<PresentationTemplate | null>(null)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [selectedLeafId, setSelectedLeafId] = useState<string | null>(null)
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  useEffect(() => { loadTemplates() }, [])

  async function loadTemplates() {
    setLoading(true)
    const res = await fetch('/api/admin/presentation_templates')
    const data = await res.json()
    if (res.ok) setTemplates(Array.isArray(data) ? data : [])
    setLoading(false)
  }

  function flash(text: string) {
    setMsg(text)
    setTimeout(() => setMsg(''), 4000)
  }

  function selectLeaf(leafId: string | null, blockId: string | null) {
    setSelectedLeafId(leafId)
    setSelectedBlockId(blockId)
  }

  function startCreate() {
    setSelected(null)
    setForm(EMPTY_FORM)
    selectLeaf(null, null)
    setEditing(true)
    setError('')
  }

  function startEdit(t: PresentationTemplate) {
    setSelected(t)
    setForm({ name: t.name, root: t.root })
    selectLeaf(null, null)
    setEditing(true)
    setError('')
  }

  async function save() {
    if (!form.name.trim()) { setError('Name is required.'); return }
    setSaving(true); setError('')
    const method = selected ? 'PATCH' : 'POST'
    const body = selected
      ? { id: selected.id, name: form.name.trim(), root: form.root }
      : { name: form.name.trim(), root: form.root }
    const res = await fetch('/api/admin/presentation_templates', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    if (!res.ok) { setError(data.error); setSaving(false); return }
    await loadTemplates()
    setSelected(data)
    setEditing(false); setSaving(false)
    flash(selected ? 'Template updated.' : 'Template created.')
  }

  async function remove(t: PresentationTemplate) {
    if (!confirm(`Delete template "${t.name}"?`)) return
    setError('')
    const res = await fetch(`/api/admin/presentation_templates?id=${encodeURIComponent(t.id)}`, { method: 'DELETE' })
    const data = await res.json()
    if (!res.ok) { setError(data.error); return }
    if (selected?.id === t.id) { setSelected(null); setEditing(false) }
    await loadTemplates()
    flash('Template deleted.')
  }

  function onSplit(leafId: string, direction: SplitDirection, sizes: number[]) {
    setForm((f) => ({ ...f, root: applySplit(f.root, leafId, direction, sizes) }))
    // Select the first new column immediately — otherwise the toolbar just closes and the new
    // columns' controls (including "Remove this section") are invisible until clicked again.
    selectLeaf(`${leafId}-0`, null)
  }

  function onAddSection() {
    setForm((f) => ({ ...f, root: addSection(f.root) }))
    selectLeaf(null, null)
  }

  function onRemoveSection(parentSplitId: string, leafId: string) {
    setForm((f) => ({ ...f, root: removeChildFromSplit(f.root, parentSplitId, leafId) }))
    selectLeaf(null, null)
  }

  function onResize(parentSplitId: string, leafId: string, size: number) {
    setForm((f) => ({ ...f, root: setChildSize(f.root, parentSplitId, leafId, size) }))
  }

  // Exactly 2 siblings: a single slider drags the split point directly — moving this section's
  // size always moves its sibling to exactly 100 - size, so the pair can never go out of sync.
  function onResizeLinked(parentSplitId: string, leafId: string, siblingId: string, size: number) {
    setForm((f) => {
      const withThis = setChildSize(f.root, parentSplitId, leafId, size)
      return { ...f, root: setChildSize(withThis, parentSplitId, siblingId, 100 - size) }
    })
  }

  function onUpdateBlock(leafId: string, blockId: string, patch: Partial<Block>) {
    setForm((f) => ({ ...f, root: updateBlockInLeaf(f.root, leafId, blockId, patch) }))
  }

  // Dropping a sidebar component onto an existing section appends it there.
  function onDropBlock(leafId: string, kind: BlockKind) {
    setForm((f) => ({ ...f, root: addBlock(f.root, leafId, kind) }))
  }

  // Dropping onto empty canvas space creates a new section pre-filled with the dragged component
  // (addSection() always seeds a default 'text' block; swap it to the kind that was dragged).
  function onDropNewSection(kind: BlockKind) {
    setForm((f) => {
      const before = collectLeaves(f.root)
      const afterRoot = addSection(f.root)
      const afterLeaves = collectLeaves(afterRoot)
      const newLeafId = [...afterLeaves.keys()].find((id) => !before.has(id))
      if (!newLeafId) return { ...f, root: afterRoot }
      const blockId = afterLeaves.get(newLeafId)!.blocks[0].id
      selectLeaf(newLeafId, null)
      return { ...f, root: updateBlockInLeaf(afterRoot, newLeafId, blockId, { kind }) }
    })
  }

  function onRemoveBlock(leafId: string, blockId: string) {
    setForm((f) => ({ ...f, root: removeBlock(f.root, leafId, blockId) }))
  }

  // blockId null → the section itself is selected: structural controls only (size/split/remove),
  // never a list of components. blockId set → exactly one component's own small properties.
  function renderToolbar(leafId: string, leaf: SectionLeaf, blockId: string | null) {
    const parentSplit = findParentSplit(form.root, leafId)

    if (blockId) {
      const block = leaf.blocks.find((b) => b.id === blockId)
      if (!block) return null
      return (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">{block.kind}</span>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={block.required}
                onChange={(e) => onUpdateBlock(leafId, block.id, { required: e.target.checked })}
              />
              Required
            </label>
            {leaf.blocks.length > 1 ? (
              <button
                onClick={() => {
                  if (!confirm('Remove this component?')) return
                  onRemoveBlock(leafId, block.id); selectLeaf(leafId, null)
                }}
                className="ml-auto flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-medium text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20"
                title="Remove this component"
              >
                <X weight="light" size={12} /> Remove
              </button>
            ) : parentSplit && (
              <button
                onClick={() => { if (confirm('Remove this section?')) onRemoveSection(parentSplit.id, leafId) }}
                className="ml-auto flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-medium text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20"
                title="This is the only component in the section — remove the whole section instead"
              >
                <X weight="light" size={12} /> Remove section
              </button>
            )}
          </div>
          <StylePanel
            value={block.default_style ?? {}}
            onChange={(s) => onUpdateBlock(leafId, block.id, { default_style: Object.keys(s).length > 0 ? s : undefined })}
          />
        </div>
      )
    }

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
                  onResizeLinked(parentSplit.id, leafId, siblingId, Number(e.target.value))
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
                onChange={(e) => onResize(parentSplit.id, leafId, Number(e.target.value) || 0)}
                className="field w-16 text-xs"
              />
              <span className="text-xs text-muted-foreground">%</span>
              <span className={cn('ml-auto text-[11px] font-medium', total === 100 ? 'text-muted-foreground' : 'text-red-600')}>
                total: {total}%
              </span>
            </div>
          )
        ) : (
          <p className="text-[11px] text-muted-foreground">Fills the whole template.</p>
        )}

        <p className="text-[11px] text-muted-foreground border-t border-border pt-2">
          Click a component to edit it, or drag one from the sidebar to add another.
        </p>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
          <button
            onClick={() => onSplit(leafId, 'row', [50, 50])}
            className="rounded-lg border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary transition-colors"
          >
            Split ↔
          </button>
          <button
            onClick={() => onSplit(leafId, 'column', [50, 50])}
            className="rounded-lg border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary transition-colors"
          >
            Split ↕
          </button>
          {parentSplit && (
            <button
              onClick={() => { if (confirm('Remove this section?')) onRemoveSection(parentSplit.id, leafId) }}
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
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3">
          <Stack weight="light" size={20} className="text-muted-foreground shrink-0" />
          <h1 className="text-base font-bold text-foreground shrink-0">Presentation Templates</h1>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 pt-6 space-y-4">
        {msg && (
          <p className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400">{msg}</p>
        )}
        {error && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-400">{error}</p>
        )}

        <div className={cn('grid grid-cols-1 gap-4', editing ? 'md:grid-cols-[minmax(0,200px)_1fr_220px]' : 'md:grid-cols-[minmax(0,260px)_1fr]')}>
          <div className="space-y-2">
            <button
              onClick={startCreate}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <Plus weight="bold" size={15} /> New template
            </button>

            {loading ? (
              <div className="flex justify-center py-8"><Spinner weight="light" size={24} className="animate-spin text-muted-foreground" /></div>
            ) : (
              <ul className="space-y-1.5">
                {templates.map((t) => (
                  <li key={t.id}>
                    <button
                      onClick={() => { setSelected(t); setEditing(false); setError('') }}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-colors',
                        selected?.id === t.id ? 'border-primary bg-primary/5 text-foreground' : 'border-border text-muted-foreground hover:border-primary/40',
                      )}
                    >
                      <span className="truncate">{t.name}</span>
                    </button>
                  </li>
                ))}
                {templates.length === 0 && (
                  <p className="py-6 text-center text-xs text-muted-foreground">No templates yet.</p>
                )}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            {editing ? (
              <div className="space-y-3">
                <input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Template name"
                  className="field"
                />

                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">Click a section to style it, split it, or resize it.</p>
                  <button
                    onClick={onAddSection}
                    className="flex shrink-0 items-center gap-1 rounded-lg border border-dashed border-border px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                  >
                    <Plus weight="bold" size={12} /> Add section
                  </button>
                </div>
                <SectionTreeEditor
                  template={form}
                  selectedLeafId={selectedLeafId}
                  selectedBlockId={selectedBlockId}
                  onSelect={selectLeaf}
                  renderToolbar={renderToolbar}
                  onDropBlock={onDropBlock}
                  onDropNewSection={onDropNewSection}
                />

                <div className="flex gap-2 pt-1">
                  <button
                    onClick={save}
                    disabled={saving}
                    className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 transition-colors"
                  >
                    {saving ? <Spinner weight="light" size={15} className="animate-spin" /> : <FloppyDisk weight="fill" size={15} />}
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                  <button onClick={() => setEditing(false)} className="text-sm text-muted-foreground hover:text-foreground transition-colors px-2">
                    Cancel
                  </button>
                </div>
              </div>
            ) : selected ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-base font-semibold text-foreground">{selected.name}</p>
                  <div className="flex gap-2">
                    <button onClick={() => startEdit(selected)} className="icon-btn" title="Edit">
                      <PencilSimple weight="light" size={15} />
                    </button>
                    <button onClick={() => remove(selected)} className="icon-btn hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20" title="Delete">
                      <Trash weight="light" size={15} />
                    </button>
                  </div>
                </div>
                <div className="flex min-h-[220px] flex-col rounded-2xl border border-border bg-muted/30 p-4">
                  <div className="min-h-0 flex-1">
                    <SectionRootDisplay template={selected} page={{ leaves: {} }} fullscreen={false} showStructure />
                  </div>
                </div>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-muted-foreground">
                Select a template, or create a new one.
              </p>
            )}
          </div>

          {editing && (
            <div>
              <ComponentPalette />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
