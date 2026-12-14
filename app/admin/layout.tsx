'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Lock, List, X, CaretDown } from '@phosphor-icons/react'
import { getUser } from '@/lib/supabase/auth'
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import { RoleContext, type AdminRole } from './role-context'

type AdminTab = {
  label: string
  href: string
  roles: readonly string[]
  children?: readonly { label: string; href: string }[]
}

// Tabs visible to each role
const ADMIN_TABS: AdminTab[] = [
  { label: 'Config',       href: '/admin',              roles: ['admin'] },
  { label: 'Topics',       href: '/admin/topics',        roles: ['admin', 'editor'] },
  { label: 'Translations', href: '/admin/translations',  roles: ['admin', 'editor'] },
  { label: 'Submissions',  href: '/admin/submissions',   roles: ['admin', 'editor'] },
  { label: 'Paths',        href: '/admin/paths',         roles: ['admin'] },
  { label: 'Quiz',         href: '/admin/quiz',          roles: ['admin', 'editor'] },
  {
    label: 'Presentations', href: '/admin/presentations', roles: ['admin', 'presenter'],
    children: [
      { label: 'Presentations', href: '/admin/presentations' },
      { label: 'Templates',     href: '/admin/presentation-templates' },
    ],
  },
  { label: 'Certificates', href: '/admin/certificates',  roles: ['admin'] },
  { label: 'References',   href: '/admin/references',    roles: ['admin'] },
  { label: 'Glossary',      href: '/admin/glossary',       roles: ['admin'] },
  { label: 'History',      href: '/admin/history',        roles: ['admin'] },
  { label: 'Dedup',          href: '/admin/dedup',          roles: ['admin'] },
  { label: 'Notifications', href: '/admin/notifications', roles: ['admin'] },
  { label: 'Analytics',     href: '/admin/analytics',     roles: ['admin'] },
  { label: 'Users',        href: '/admin/users',         roles: ['admin'] },
  { label: 'Testing',      href: '/admin/testing',       roles: ['admin'] },
  { label: 'Organization', href: '/admin/organization',  roles: ['admin'] },
  { label: 'Boards',       href: '/admin/boards',        roles: ['admin'] },
]

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<'loading' | 'denied' | 'ok'>('loading')
  const [role, setRole]     = useState<AdminRole>('editor')
  const [menuOpen, setMenuOpen] = useState(false)
  const [openSubmenu, setOpenSubmenu] = useState<string | null>(null)
  const [submenuPos, setSubmenuPos] = useState<{ left: number; top: number } | null>(null)
  const submenuButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const pathname = usePathname()

  function openSubmenuFor(href: string) {
    const button = submenuButtonRefs.current[href]
    if (button) {
      const rect = button.getBoundingClientRect()
      setSubmenuPos({ left: rect.left, top: rect.bottom })
    }
    setOpenSubmenu(href)
  }

  useEffect(() => {
    async function check() {
      const u = await getUser()
      if (!u || !isSupabaseConfigured()) { setStatus('denied'); return }
      const { data } = await createClient()
        .from('admins')
        .select('user_id, role')
        .eq('user_id', u.id)
        .maybeSingle()
      if (!data) { setStatus('denied'); return }
      // superadmin has every admin capability but isn't a distinct tab/UI role
      setRole(data.role === 'superadmin' ? 'admin' : (data.role as AdminRole) ?? 'editor')
      setStatus('ok')
    }
    check()
  }, [])

  useEffect(() => { setMenuOpen(false); setOpenSubmenu(null) }, [pathname])

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (status === 'denied') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
        <Lock weight="light" size={40} className="text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Admin access required.</p>
        <Link href="/" className="text-xs text-primary hover:underline">Go home</Link>
      </div>
    )
  }

  const visibleTabs = ADMIN_TABS.filter((t) => (t.roles as readonly string[]).includes(role))

  return (
    <RoleContext.Provider value={role}>
      <div className="min-h-screen bg-background">
        <div className="border-b border-border bg-card sticky top-0 z-30">
          <div className="mx-auto max-w-5xl px-4">
            {/* Desktop: scrollable tab row */}
            <div className="hidden sm:flex gap-1 overflow-x-auto no-scrollbar">
              {visibleTabs.map((tab) => {
                if (tab.children) {
                  const childActive = tab.children.some((c) => pathname.startsWith(c.href))
                  const isOpen = openSubmenu === tab.href
                  return (
                    <div
                      key={tab.href}
                      className="relative"
                      onMouseEnter={() => openSubmenuFor(tab.href)}
                      onMouseLeave={() => setOpenSubmenu(null)}
                    >
                      <button
                        ref={(el) => { submenuButtonRefs.current[tab.href] = el }}
                        type="button"
                        onClick={() => (isOpen ? setOpenSubmenu(null) : openSubmenuFor(tab.href))}
                        className={cn(
                          'flex shrink-0 items-center gap-1 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap',
                          childActive
                            ? 'border-primary text-primary'
                            : 'border-transparent text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {tab.label}
                        <CaretDown weight="bold" size={10} />
                      </button>
                      {isOpen && submenuPos && typeof document !== 'undefined' && createPortal(
                        <div
                          className="fixed z-40 min-w-[10rem] rounded-lg border border-border bg-card py-1 shadow-lg"
                          style={{ left: submenuPos.left, top: submenuPos.top }}
                          onMouseEnter={() => openSubmenuFor(tab.href)}
                          onMouseLeave={() => setOpenSubmenu(null)}
                        >
                          {tab.children.map((child) => {
                            const childIsActive = pathname.startsWith(child.href)
                            return (
                              <Link
                                key={child.href}
                                href={child.href}
                                className={cn(
                                  'block px-3 py-2 text-sm whitespace-nowrap transition-colors',
                                  childIsActive
                                    ? 'text-primary bg-primary/8'
                                    : 'text-muted-foreground hover:text-foreground hover:bg-muted',
                                )}
                              >
                                {child.label}
                              </Link>
                            )
                          })}
                        </div>,
                        document.body,
                      )}
                    </div>
                  )
                }

                const active = tab.href === '/admin'
                  ? pathname === '/admin'
                  : pathname.startsWith(tab.href)
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    className={cn(
                      'shrink-0 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap',
                      active
                        ? 'border-primary text-primary'
                        : 'border-transparent text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {tab.label}
                  </Link>
                )
              })}
            </div>

            {/* Mobile: active label + hamburger */}
            <div className="flex sm:hidden items-center justify-between py-3">
              <span className="text-sm font-semibold text-foreground">
                {(() => {
                  for (const tab of visibleTabs) {
                    const child = tab.children?.find((c) => pathname.startsWith(c.href))
                    if (child) return child.label
                    if (tab.href === '/admin' ? pathname === '/admin' : pathname.startsWith(tab.href)) return tab.label
                  }
                  return 'Admin'
                })()}
              </span>
              <button
                onClick={() => setMenuOpen((o) => !o)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground transition-colors"
                aria-label="Toggle menu"
              >
                {menuOpen ? <X weight="light" size={20} /> : <List weight="light" size={20} />}
              </button>
            </div>

            {/* Mobile dropdown */}
            {menuOpen && (
              <div className="sm:hidden border-t border-border pb-2">
                {visibleTabs.map((tab) => {
                  if (tab.children) {
                    return (
                      <div key={tab.href}>
                        <div className="px-2 pt-2.5 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {tab.label}
                        </div>
                        {tab.children.map((child) => {
                          const childIsActive = pathname.startsWith(child.href)
                          return (
                            <Link
                              key={child.href}
                              href={child.href}
                              className={cn(
                                'block px-4 py-2.5 text-sm font-medium rounded-xl transition-colors',
                                childIsActive
                                  ? 'text-primary bg-primary/8'
                                  : 'text-muted-foreground hover:text-foreground hover:bg-muted',
                              )}
                            >
                              {child.label}
                            </Link>
                          )
                        })}
                      </div>
                    )
                  }

                  const active = tab.href === '/admin'
                    ? pathname === '/admin'
                    : pathname.startsWith(tab.href)
                  return (
                    <Link
                      key={tab.href}
                      href={tab.href}
                      className={cn(
                        'block px-2 py-2.5 text-sm font-medium rounded-xl transition-colors',
                        active
                          ? 'text-primary bg-primary/8'
                          : 'text-muted-foreground hover:text-foreground hover:bg-muted',
                      )}
                    >
                      {tab.label}
                    </Link>
                  )
                })}
              </div>
            )}
          </div>
        </div>
        {children}
      </div>
    </RoleContext.Provider>
  )
}
