import { driver, type Driver } from 'driver.js'
import { BASE_TOUR_CONFIG, menuTriggerSelector } from './tourConfig'
import { markLoggedInTourSeen } from '@/lib/onboarding/tourFlags'

// Guides a user through opening Learning Paths and reaching the point of
// taking a quiz, right after their first sign-in post-registration. Ends on
// the Paths list (app/paths/page.tsx) rather than scripting into a specific
// path's quiz — path/tier/topic combinations are too variable to target with
// a stable selector, so the final popover explains the rest in words.
export function startLoggedInTour(userId: string): Driver {
  const tour = driver({
    ...BASE_TOUR_CONFIG,
    onDestroyed: () => markLoggedInTourSeen(userId),
    steps: [
      {
        popover: {
          title: "You're in!",
          description: "Let's find a Learning Path and take your first quiz.",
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
        element: () => document.querySelector('[data-tour="paths-link"]') as Element,
        waitForElement: 1000,
        advanceOnClick: true,
        popover: {
          title: 'Learning Paths',
          description: 'Tap here to browse Learning Paths — curated topic sequences with quizzes.',
          side: 'bottom',
        },
      },
      {
        element: () => document.querySelector('[data-tour="first-path-card"]') as Element,
        waitForElement: 3000,
        popover: {
          title: 'Pick a path',
          description:
            'Tap a path to see its topics, then open a tier below each topic to start your first quiz.',
          side: 'bottom',
        },
      },
    ],
  })

  tour.drive()
  return tour
}
