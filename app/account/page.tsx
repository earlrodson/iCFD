'use client'

import { useEffect, useState } from 'react'
import {
  SignIn,
  SignOut,
  Warning,
  EnvelopeSimple,
  GoogleLogo,
  AppleLogo,
} from '@phosphor-icons/react'
import {
  signInWithEmail,
  signUpWithEmail,
  signInWithMagicLink,
  signInWithGoogle,
  signInWithApple,
  signOut,
  getUser,
  onAuthStateChange,
  resetPasswordForEmail,
} from '@/lib/supabase/auth'
import { fetchUserSettingsFromCloud, fetchProfileFromCloud, type UserProfile } from '@/lib/supabase/sync'
import { useFavoritesStore } from '@/store/useFavoritesStore'
import { useNotesStore } from '@/store/useNotesStore'
import { useReadingStore } from '@/store/useReadingStore'
import { useAppStore } from '@/store/useAppStore'
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client'
import { isQuizTier, TIER_LABELS, type QuizTier } from '@/lib/content/quizTiers'
import { CertificateModal } from '@/components/certificates/CertificateModal'
import { CertificatePreview } from '@/components/certificates/CertificatePreview'
import {
  DEFAULT_BASE_IMAGE_URL,
  resolvePlaceholders,
  formatIssueDate,
  type CertificatePlaceholder,
} from '@/lib/content/certificateTemplate'
import { useSiteConfig } from '@/lib/useSiteConfig'
import { ProfileEditor } from '@/components/account/ProfileEditor'
import type { User as SupabaseUser } from '@/lib/supabase/auth'

type AuthMode = 'signin' | 'signup' | 'magic' | 'reset'

interface EarnedCertificate {
  path_slug: string
  path_title: string
  tier: QuizTier
  serial_code: string
  issued_at: string
}

interface CertificateTemplate {
  base_image_url: string
  placeholders: CertificatePlaceholder[]
}

export default function AccountPage() {
  const [user, setUser] = useState<SupabaseUser | null>(null)
  const [mode, setMode] = useState<AuthMode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [authError, setAuthError] = useState('')
  const [magicSent, setMagicSent] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [certificates, setCertificates] = useState<EarnedCertificate[]>([])
  const [certTemplates, setCertTemplates] = useState<Record<string, CertificateTemplate>>({})
  const [viewingCertKey, setViewingCertKey] = useState<string | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const { certificateNationalPresident, certificateNationalSpiritualAdviser, googleLoginEnabled, appleLoginEnabled } = useSiteConfig()

  const { favoriteIds } = useFavoritesStore()
  const { notes } = useNotesStore()
  const { readProgress } = useReadingStore()
  const { setLanguage, setFontSize } = useAppStore()

  // Initial auth state + subscribe to changes
  useEffect(() => {
    getUser().then(setUser)
    return onAuthStateChange(setUser)
  }, [])

  // Sync user settings from cloud on sign-in
  useEffect(() => {
    if (!user) return
    fetchUserSettingsFromCloud(user.id).then((s) => {
      if (!s) return
      if (s.language) setLanguage(s.language as 'en' | 'tl' | 'ceb')
      if (s.font_size) setFontSize(s.font_size as 'small' | 'medium' | 'large')
    })
  }, [user, setLanguage, setFontSize])

  // Profile fields (name, location, CFD membership, etc.)
  useEffect(() => {
    if (!user) { setProfile(null); return }
    fetchProfileFromCloud(user.id).then(setProfile)
  }, [user])

  // Earned certificates — RLS scopes this to the signed-in user's own rows.
  useEffect(() => {
    if (!user) { setCertificates([]); setCertTemplates({}); return }
    createClient()
      .from('certificates')
      .select('path_slug, tier, serial_code, issued_at, paths(title)')
      .eq('user_id', user.id)
      .order('issued_at', { ascending: false })
      .then(({ data }) => {
        const earned = (data ?? [])
          .filter((c): c is typeof c & { tier: QuizTier } => isQuizTier(c.tier))
          .map((c) => ({
            path_slug: c.path_slug,
            path_title: c.paths?.title ?? c.path_slug,
            tier: c.tier,
            serial_code: c.serial_code,
            issued_at: c.issued_at,
          }))
        setCertificates(earned)
        if (earned.length === 0) return

        createClient()
          .from('certificate_templates')
          .select('path_slug, tier, base_image_url, placeholders')
          .in('path_slug', [...new Set(earned.map((c) => c.path_slug))])
          .then(({ data: templates }) => {
            setCertTemplates(
              Object.fromEntries(
                (templates ?? []).map((t) => [
                  `${t.path_slug}:${t.tier}`,
                  { base_image_url: t.base_image_url, placeholders: (t.placeholders as unknown as CertificatePlaceholder[]) ?? [] },
                ]),
              ),
            )
          })
      })
  }, [user])

  async function handleEmailAuth(e: React.FormEvent) {
    e.preventDefault()
    setAuthError('')
    setLoading(true)
    try {
      const result =
        mode === 'signin'
          ? await signInWithEmail(email, password)
          : await signUpWithEmail(email, password, displayName)

      if (result.error) {
        setAuthError(result.error.message)
      } else if (mode === 'signup' && !result.data?.session) {
        setAuthError('Check your email for a confirmation link, then sign in.')
      }
    } finally {
      setLoading(false)
    }
  }

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault()
    setAuthError('')
    setLoading(true)
    try {
      const { error } = await signInWithMagicLink(email)
      if (error) setAuthError(error.message)
      else setMagicSent(true)
    } finally {
      setLoading(false)
    }
  }

  async function handlePasswordReset(e: React.FormEvent) {
    e.preventDefault()
    setAuthError('')
    setLoading(true)
    try {
      const { error } = await resetPasswordForEmail(email)
      if (error) setAuthError(error.message)
      else setResetSent(true)
    } finally {
      setLoading(false)
    }
  }

  // ── Not configured ─────────────────────────────────────────────────────────

  if (!isSupabaseConfigured()) {
    return (
      <div className="min-h-screen bg-background">
        <div className="mx-auto max-w-md px-4 pt-10 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
            <Warning weight="light" size={32} className="text-amber-500" />
          </div>
          <h1 className="text-xl font-bold text-foreground">Cloud Sync Not Configured</h1>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            Add your Supabase credentials to <code className="rounded bg-muted px-1">.env.local</code> to enable account features.
          </p>
          <div className="mt-4 rounded-xl bg-muted p-3 text-left text-xs font-mono text-muted-foreground space-y-1">
            <p>NEXT_PUBLIC_SUPABASE_URL=https://…supabase.co</p>
            <p>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sbp_…</p>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Find these in your Supabase dashboard → Project Settings → API
          </p>
        </div>
      </div>
    )
  }

  // ── Signed in ──────────────────────────────────────────────────────────────

  if (user) {
    const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ')
      || (user.user_metadata?.display_name as string | undefined)
      || user.email
      || 'User'
    const readCount = Object.values(readProgress).filter((p) => p.isRead).length

    return (
      <div className="min-h-screen bg-background">
        <div className="mx-auto max-w-md px-4 pt-10">
          {/* Profile */}
          <ProfileEditor user={user} profile={profile} onProfileChange={setProfile} />

          {/* Stats */}
          <div className="mt-4 grid grid-cols-3 gap-3">
            {[
              { label: 'Favorites', value: favoriteIds.length },
              { label: 'Notes', value: Object.keys(notes).length },
              { label: 'Read', value: readCount },
            ].map(({ label, value }) => (
              <div key={label} className="rounded-xl bg-card border border-border p-3 text-center shadow-sm">
                <p className="text-xl font-bold text-foreground">{value}</p>
                <p className="text-xs text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>

          {/* Certificates album */}
          {certificates.length > 0 && (
            <div className="mt-4">
              <h2 className="mb-2 text-sm font-semibold text-foreground">Certificates</h2>
              <div className="grid grid-cols-2 gap-3">
                {certificates.map((cert) => {
                  const template = certTemplates[`${cert.path_slug}:${cert.tier}`]
                  return (
                    <button
                      key={`${cert.path_slug}-${cert.tier}`}
                      onClick={() => setViewingCertKey(`${cert.path_slug}:${cert.tier}`)}
                      className="text-left"
                    >
                      <CertificatePreview
                        imageUrl={template?.base_image_url || DEFAULT_BASE_IMAGE_URL}
                        placeholders={resolvePlaceholders(template?.placeholders)}
                        values={{
                          name,
                          issue_date: formatIssueDate(cert.issued_at),
                          serial_code: cert.serial_code,
                          national_president: certificateNationalPresident,
                          national_spiritual_adviser: certificateNationalSpiritualAdviser,
                        }}
                        alt={`${cert.path_title} — ${TIER_LABELS[cert.tier]} Certificate`}
                        className="shadow-sm hover:opacity-90 transition-opacity"
                      />
                      <p className="mt-1.5 truncate text-xs font-medium text-foreground">
                        {cert.path_title} — {TIER_LABELS[cert.tier]}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {new Date(cert.issued_at).toLocaleDateString()}
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Sign out */}
          <div className="mt-6">
            <button
              onClick={() => signOut()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card p-3 text-sm text-muted-foreground hover:text-red-500 transition-colors shadow-sm"
            >
              <SignOut weight="light" size={18} />
              Sign Out
            </button>
          </div>
        </div>

        {viewingCertKey && (() => {
          const cert = certificates.find((c) => `${c.path_slug}:${c.tier}` === viewingCertKey)
          if (!cert) return null
          return (
            <CertificateModal
              pathSlug={cert.path_slug}
              pathTitle={cert.path_title}
              tier={cert.tier}
              serialCode={cert.serial_code}
              issuedAt={cert.issued_at}
              recipientName={name}
              onClose={() => setViewingCertKey(null)}
            />
          )
        })()}
      </div>
    )
  }

  // ── Sign in / up ───────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-md px-4 pt-10">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
            <SignIn weight="light" size={32} className="text-primary" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">
            {mode === 'magic' ? 'Magic Link' : mode === 'signup' ? 'Create Account' : mode === 'reset' ? 'Reset Password' : 'Sign In'}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sync favorites, notes, and progress across all your devices.
          </p>
        </div>

        {/* OAuth */}
        {(googleLoginEnabled || appleLoginEnabled) && (
          <div className="space-y-2 mb-5">
            {googleLoginEnabled && (
              <button
                onClick={signInWithGoogle}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted transition-colors shadow-sm"
              >
                <GoogleLogo weight="bold" size={18} />
                Continue with Google
              </button>
            )}
            {appleLoginEnabled && (
              <button
                onClick={signInWithApple}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted transition-colors shadow-sm"
              >
                <AppleLogo weight="fill" size={18} />
                Continue with Apple
              </button>
            )}
          </div>
        )}

        {/* Divider */}
        {(googleLoginEnabled || appleLoginEnabled) && (
          <div className="relative mb-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-background px-3 text-xs text-muted-foreground">or</span>
            </div>
          </div>
        )}

        {/* Reset password */}
        {mode === 'reset' ? (
          resetSent ? (
            <div className="rounded-2xl bg-primary/5 border border-primary/20 p-5 text-center">
              <EnvelopeSimple weight="light" size={32} className="mx-auto mb-2 text-primary" />
              <p className="text-sm font-medium text-foreground">Check your email</p>
              <p className="mt-1 text-xs text-muted-foreground">
                We sent a password reset link to <strong>{email}</strong>.
              </p>
              <button
                onClick={() => { setResetSent(false); setMode('signin') }}
                className="mt-3 text-xs text-primary hover:underline"
              >
                Back to sign in
              </button>
            </div>
          ) : (
            <form onSubmit={handlePasswordReset} className="space-y-3">
              <label htmlFor="reset-email" className="sr-only">Email</label>
              <input
                id="reset-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl bg-card border border-border px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {authError && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-900/20 dark:text-red-400">
                  {authError}
                </p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-60"
              >
                {loading ? 'Sending…' : 'Send Reset Link'}
              </button>
              <button
                type="button"
                onClick={() => { setMode('signin'); setAuthError('') }}
                className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Back to sign in
              </button>
            </form>
          )
        ) : mode === 'magic' ? (
          magicSent ? (
            <div className="rounded-2xl bg-primary/5 border border-primary/20 p-5 text-center">
              <EnvelopeSimple weight="light" size={32} className="mx-auto mb-2 text-primary" />
              <p className="text-sm font-medium text-foreground">Check your email</p>
              <p className="mt-1 text-xs text-muted-foreground">
                We sent a sign-in link to <strong>{email}</strong>.
              </p>
              <button
                onClick={() => { setMagicSent(false); setMode('signin') }}
                className="mt-3 text-xs text-primary hover:underline"
              >
                Back to sign in
              </button>
            </div>
          ) : (
            <form onSubmit={handleMagicLink} className="space-y-3">
              <label htmlFor="magic-email" className="sr-only">Email</label>
              <input
                id="magic-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl bg-card border border-border px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {authError && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-900/20 dark:text-red-400">
                  {authError}
                </p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-60"
              >
                {loading ? 'Sending…' : 'Send Magic Link'}
              </button>
              <button
                type="button"
                onClick={() => setMode('signin')}
                className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Use password instead
              </button>
            </form>
          )
        ) : (
          /* Email + password */
          <form onSubmit={handleEmailAuth} className="space-y-3">
            {mode === 'signup' && (
              <>
                <label htmlFor="signup-name" className="sr-only">Display name</label>
                <input
                  id="signup-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Display name (optional)"
                  className="w-full rounded-xl bg-card border border-border px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </>
            )}
            <label htmlFor="auth-email" className="sr-only">Email</label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-xl bg-card border border-border px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <label htmlFor="auth-password" className="sr-only">Password</label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min. 6 characters)"
              className="w-full rounded-xl bg-card border border-border px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary"
            />
            {authError && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-900/20 dark:text-red-400">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-60"
            >
              {loading ? 'Please wait…' : mode === 'signin' ? 'Sign In' : 'Create Account'}
            </button>
          </form>
        )}

        {/* Mode switchers */}
        <div className="mt-5 space-y-2 text-center">
          {mode === 'signin' && (
            <button
              onClick={() => { setMode('reset'); setAuthError('') }}
              className="block w-full text-sm text-muted-foreground hover:text-primary transition-colors"
            >
              Forgot password?
            </button>
          )}
          {mode !== 'magic' && mode !== 'reset' && (
            <button
              onClick={() => { setMode('magic'); setAuthError('') }}
              className="block w-full text-sm text-muted-foreground hover:text-primary transition-colors"
            >
              Sign in with magic link (no password)
            </button>
          )}
          {mode !== 'signup' && mode !== 'magic' && mode !== 'reset' && (
            <button
              onClick={() => { setMode('signup'); setAuthError('') }}
              className="block w-full text-sm text-muted-foreground hover:text-primary transition-colors"
            >
              Don&apos;t have an account? Sign up
            </button>
          )}
          {mode === 'signup' && (
            <button
              onClick={() => { setMode('signin'); setAuthError('') }}
              className="block w-full text-sm text-muted-foreground hover:text-primary transition-colors"
            >
              Already have an account? Sign in
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
