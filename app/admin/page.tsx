'use client'

import { useEffect, useState } from 'react'
import { FloppyDisk, ArrowClockwise, Trash, UserPlus, Translate } from '@phosphor-icons/react'
import { createClient } from '@/lib/supabase/client'
import { getSession } from '@/lib/supabase/auth'

const TRANSLATION_KEYS = ['translation_provider', 'translation_fallback', 'translation_prompt']
const PROVIDER_OPTIONS = ['claude', 'openai', 'google', 'azure', 'none']

interface ConfigRow {
  key: string
  value: string
  description: string | null
  updated_at: string
}

interface AdminRow {
  user_id: string
  email: string
  created_at: string
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

function isBooleanValue(value: string) {
  return value === 'true' || value === 'false'
}

function BoolToggle({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const checked = value === 'true'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(checked ? 'false' : 'true')}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-primary' : 'bg-muted'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  )
}

export default function AdminPage() {
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)

  const [rows, setRows]     = useState<ConfigRow[]>([])
  const [edits, setEdits]   = useState<Record<string, string>>({})
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [saveError, setSaveError]   = useState('')

  const [admins, setAdmins]             = useState<AdminRow[]>([])
  const [newAdminEmail, setNewAdminEmail] = useState('')
  const [adminMsg, setAdminMsg]         = useState('')

  useEffect(() => {
    getSession().then((s) => setCurrentUserId(s?.user.id ?? null))
    loadConfig()
    loadAdmins()
  }, [])

  async function loadConfig() {
    const { data } = await createClient()
      .from('site_config')
      .select('key, value, description, updated_at')
      .order('key')
    if (data) {
      setRows(data)
      const initial: Record<string, string> = {}
      data.forEach((r) => { initial[r.key] = r.value })
      setEdits(initial)
    }
  }

  async function saveConfig() {
    setSaveStatus('saving'); setSaveError('')
    const updates = Object.entries(edits).map(([key, value]) => ({ key, value }))
    const { error } = await createClient().from('site_config').upsert(updates, { onConflict: 'key' })
    if (error) { setSaveStatus('error'); setSaveError(error.message) }
    else { setSaveStatus('saved'); await loadConfig(); setTimeout(() => setSaveStatus('idle'), 2000) }
  }

  async function loadAdmins() {
    const { data } = await createClient()
      .from('admins')
      .select('user_id, email, created_at')
      .order('created_at')
    if (data) setAdmins(data)
  }

  async function grantAdmin(e: React.FormEvent) {
    e.preventDefault()
    if (!newAdminEmail.trim()) return
    setAdminMsg('')
    const { error } = await createClient().from('admins').insert({
      user_id: '00000000-0000-0000-0000-000000000000',
      email: newAdminEmail.trim(),
      granted_by: currentUserId,
    })
    if (error) {
      setAdminMsg('Could not grant access: ' + error.message)
    } else {
      setAdminMsg(`Added ${newAdminEmail.trim()}. They will have admin access after next sign-in.`)
      setNewAdminEmail('')
      loadAdmins()
    }
  }

  async function revokeAdmin(targetUserId: string, targetEmail: string) {
    if (targetUserId === currentUserId) { setAdminMsg("You can't revoke your own access."); return }
    await createClient().from('admins').delete().eq('user_id', targetUserId)
    setAdminMsg(`Removed admin access for ${targetEmail}.`)
    loadAdmins()
  }

  const isDirty = rows.some((r) => edits[r.key] !== r.value)

  return (
    <div>
      <div className="mx-auto max-w-2xl px-4 pt-8 space-y-10">

        {/* ── App Config ── */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-foreground">App Config</h1>
              <p className="text-xs text-muted-foreground mt-0.5">Changes take effect immediately — no redeploy needed.</p>
            </div>
            <button
              onClick={loadConfig}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-muted text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Reload"
            >
              <ArrowClockwise weight="light" size={18} />
            </button>
          </div>

          <div className="space-y-3">
            {rows.map((row) => (
              <div key={row.key} className="rounded-2xl border border-border bg-card p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-mono font-semibold text-primary">{row.key}</span>
                    {row.description && <p className="mt-0.5 text-xs text-muted-foreground">{row.description}</p>}
                  </div>
                  {edits[row.key] !== row.value && (
                    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">unsaved</span>
                  )}
                </div>
                {isBooleanValue(row.value) ? (
                  <BoolToggle
                    value={edits[row.key] ?? row.value}
                    onChange={(next) => setEdits((p) => ({ ...p, [row.key]: next }))}
                  />
                ) : (
                  <input
                    type="text"
                    value={edits[row.key] ?? row.value}
                    onChange={(e) => setEdits((p) => ({ ...p, [row.key]: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-muted px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                )}
                <p className="text-right text-[10px] text-muted-foreground">
                  Last updated: {new Date(row.updated_at).toLocaleString()}
                </p>
              </div>
            ))}
          </div>

          {saveStatus === 'error' && (
            <p className="mt-3 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-400">{saveError}</p>
          )}

          <div className="mt-4 flex items-center gap-3">
            <button
              onClick={saveConfig}
              disabled={!isDirty || saveStatus === 'saving'}
              className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50 transition-colors"
            >
              <FloppyDisk weight="fill" size={16} />
              {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'saved' ? 'Saved!' : 'Save Changes'}
            </button>
            {isDirty && saveStatus === 'idle' && (
              <button
                onClick={() => { const r: Record<string,string> = {}; rows.forEach((x) => { r[x.key] = x.value }); setEdits(r) }}
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                Discard
              </button>
            )}
          </div>
        </section>

        <div className="border-t border-border" />

        {/* ── Translation Engine ── */}
        <section>
          <div className="mb-4 flex items-center gap-2">
            <Translate weight="light" size={20} className="text-muted-foreground" />
            <div>
              <h2 className="text-xl font-bold text-foreground">Translation Engine</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Controls auto-translation of TL/CEB topics. Run <code className="font-mono bg-muted px-1 rounded">pnpm db:translate</code> to batch-translate all stubs.</p>
            </div>
          </div>

          <div className="space-y-3">
            {rows.filter((r) => TRANSLATION_KEYS.includes(r.key)).map((row) => (
              <div key={row.key} className="rounded-2xl border border-border bg-card p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-mono font-semibold text-primary">{row.key}</span>
                    {row.description && <p className="mt-0.5 text-xs text-muted-foreground">{row.description}</p>}
                  </div>
                  {edits[row.key] !== row.value && (
                    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">unsaved</span>
                  )}
                </div>
                {row.key === 'translation_prompt' ? (
                  <textarea
                    value={edits[row.key] ?? row.value}
                    onChange={(e) => setEdits((p) => ({ ...p, [row.key]: e.target.value }))}
                    rows={5}
                    className="w-full rounded-xl border border-border bg-muted px-3 py-2 text-sm text-foreground font-mono focus:outline-none focus:ring-2 focus:ring-primary resize-y"
                  />
                ) : (
                  <select
                    value={edits[row.key] ?? row.value}
                    onChange={(e) => setEdits((p) => ({ ...p, [row.key]: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-muted px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {PROVIDER_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                )}
              </div>
            ))}
          </div>

          <div className="mt-4">
            <button
              onClick={saveConfig}
              disabled={!TRANSLATION_KEYS.some((k) => rows.find((r) => r.key === k && edits[k] !== r.value)) || saveStatus === 'saving'}
              className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50 transition-colors"
            >
              <FloppyDisk weight="fill" size={16} />
              {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'saved' ? 'Saved!' : 'Save Translation Config'}
            </button>
          </div>
        </section>

        <div className="border-t border-border" />

        {/* ── Admin Management ── */}
        <section>
          <div className="mb-4">
            <h2 className="text-xl font-bold text-foreground">Admins</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Admins can edit app config and manage this list.</p>
          </div>

          <div className="space-y-2 mb-5">
            {admins.map((a) => (
              <div key={a.user_id} className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-foreground">{a.email}</p>
                  <p className="text-xs text-muted-foreground">Since {new Date(a.created_at).toLocaleDateString()}</p>
                </div>
                {a.user_id !== currentUserId ? (
                  <button
                    onClick={() => revokeAdmin(a.user_id, a.email)}
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors"
                  >
                    <Trash weight="light" size={14} />
                    Revoke
                  </button>
                ) : (
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">You</span>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={grantAdmin} className="flex gap-2">
            <input
              type="email"
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              placeholder="user@email.com"
              required
              className="flex-1 rounded-xl border border-border bg-muted px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 transition-colors"
            >
              <UserPlus weight="fill" size={15} />
              Grant
            </button>
          </form>

          {adminMsg && <p className="mt-3 text-xs text-muted-foreground">{adminMsg}</p>}
        </section>
      </div>
    </div>
  )
}
