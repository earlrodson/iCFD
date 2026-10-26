'use client'

import { useEffect, useState } from 'react'
import { Plus, Trash, FloppyDisk, Spinner, Stack, PencilSimple } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import StylePanel from '@/components/presentations/StylePanel'
import { LAYOUTS, type Layout, type PresentationTemplate, type Style } from '@/lib/presentations/types'

const EMPTY_FORM = { name: '', layout: 'title-bullets' as Layout, default_style: {} as Style }

export default function PresentationTemplatesAdminPage() {
  const [templates, setTemplates] = useState<PresentationTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<PresentationTemplate | null>(null)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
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

  function startCreate() {
    setSelected(null)
    setForm(EMPTY_FORM)
    setEditing(true)
    setError('')
  }

  function startEdit(t: PresentationTemplate) {
    setSelected(t)
    setForm({ name: t.name, layout: t.layout, default_style: t.default_style ?? {} })
    setEditing(true)
    setError('')
  }

  async function save() {
    if (!form.name.trim()) { setError('Name is required.'); return }
    setSaving(true); setError('')
    const method = selected ? 'PATCH' : 'POST'
    const body = selected
      ? { id: selected.id, name: form.name.trim(), layout: form.layout, default_style: form.default_style }
      : { name: form.name.trim(), layout: form.layout, default_style: form.default_style }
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

  return (
    <div>
      <div className="sticky top-[57px] z-30 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center gap-2 px-4 py-3">
          <Stack weight="light" size={20} className="text-muted-foreground shrink-0" />
          <h1 className="text-base font-bold text-foreground shrink-0">Presentation Templates</h1>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 pt-6 space-y-4">
        {msg && (
          <p className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400">{msg}</p>
        )}
        {error && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-400">{error}</p>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,260px)_1fr]">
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
                        'flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-colors',
                        selected?.id === t.id ? 'border-primary bg-primary/5 text-foreground' : 'border-border text-muted-foreground hover:border-primary/40',
                      )}
                    >
                      <span className="truncate">{t.name}</span>
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-mono">{t.layout}</span>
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
                <select
                  value={form.layout}
                  onChange={(e) => setForm((f) => ({ ...f, layout: e.target.value as Layout }))}
                  className="field"
                >
                  {LAYOUTS.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
                <StylePanel value={form.default_style} onChange={(s) => setForm((f) => ({ ...f, default_style: s }))} />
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
                  <div>
                    <p className="text-base font-semibold text-foreground">{selected.name}</p>
                    <p className="text-xs text-muted-foreground font-mono">{selected.layout}</p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => startEdit(selected)} className="icon-btn" title="Edit">
                      <PencilSimple weight="light" size={15} />
                    </button>
                    <button onClick={() => remove(selected)} className="icon-btn hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20" title="Delete">
                      <Trash weight="light" size={15} />
                    </button>
                  </div>
                </div>
                <fieldset disabled className="opacity-80">
                  <StylePanel value={selected.default_style} onChange={() => {}} />
                </fieldset>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-muted-foreground">
                Select a template, or create a new one.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
