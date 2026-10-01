'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { getUser, onAuthStateChange } from '@/lib/supabase/auth'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { hasSeenVisitorTour, hasSeenLoggedInTour } from '@/lib/onboarding/tourFlags'
import type { Driver } from 'driver.js'

// Mounted once in the root layout (persists across client-side navigation,
// same as Header/AppDrawer) so a tour can span a menu click -> drawer link ->
// page navigation without losing its driver.js instance. Decides which of
// the two onboarding tours (if any) to start, and only ever runs one.
export function OnboardingTours() {
  const pathname = usePathname()
  const activeTour = useRef<Driver | null>(null)
  const decided = useRef(false)
  // undefined = auth state not resolved yet, null = guest
  const userId = useRef<string | null | undefined>(undefined)

  function attemptStart(path: string) {
    if (decided.current || userId.current === undefined) return
    if (activeTour.current?.isActive()) return

    if (userId.current) {
      const uid = userId.current
      if (hasSeenLoggedInTour(uid)) return
      decided.current = true
      import('./loggedInTour').then(({ startLoggedInTour }) => {
        activeTour.current = startLoggedInTour(uid)
      })
      return
    }

    // Only greet guests on the home page — other pages may be mid-task (e.g.
    // reading a shared topic link) where popping a tour would be intrusive.
    if (path !== '/' || hasSeenVisitorTour()) return
    decided.current = true
    import('./visitorTour').then(({ startVisitorTour }) => {
      activeTour.current = startVisitorTour()
    })
  }

  useEffect(() => {
    if (!isSupabaseConfigured()) return

    getUser().then((user) => {
      userId.current = user?.id ?? null
      attemptStart(pathname)
    })

    return onAuthStateChange((user) => {
      userId.current = user?.id ?? null
      attemptStart(pathname)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Re-check when the guest navigates to the home page after mounting
  // elsewhere (e.g. a deep link into a topic).
  useEffect(() => {
    attemptStart(pathname)
  }, [pathname])

  return null
}
