import { driver, type Driver } from 'driver.js'
import { BASE_TOUR_CONFIG, menuTriggerSelector } from './tourConfig'
import { markVisitorTourSeen } from '@/lib/onboarding/tourFlags'

// Guides a first-time, not-signed-in visitor to the "Sign in" entry in the
// app menu drawer, which doubles as the sign-up form (see app/account/page.tsx).
// Every step uses advanceOnClick so the user drives the tour by performing
// the real action (open menu, tap Sign in) rather than scripted clicks.
export function startVisitorTour(): Driver {
  const tour = driver({
    ...BASE_TOUR_CONFIG,
    onDestroyed: markVisitorTourSeen,
    steps: [
      {
        popover: {
          title: 'Welcome to iCFD',
          description:
            "Let's get you a free account so your reading progress, quizzes, and certificates are saved.",
        },
      },
      {
        element: menuTriggerSelector(),
        advanceOnClick: true,
        popover: {
          title: 'Open the menu',
          description: 'Tap here to open the app menu.',
          side: 'bottom',
        },
      },
      {
        element: () => document.querySelector('[data-tour="signin-link"]') as Element,
        waitForElement: 1000,
        popover: {
          title: 'Create your account',
          description: 'Tap here to sign up — it only takes a minute.',
          side: 'bottom',
        },
      },
    ],
  })

  tour.drive()
  return tour
}
