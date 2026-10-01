import { type Config } from 'driver.js'

// Tailwind's `md` breakpoint — Header's hamburger is `hidden md:flex`,
// MobileNav's Menu tab is `md:hidden`, so only one is ever visible/clickable.
const MD_BREAKPOINT = 768

export function menuTriggerSelector(): string {
  return typeof window !== 'undefined' && window.innerWidth >= MD_BREAKPOINT
    ? '[data-tour="menu-trigger-desktop"]'
    : '[data-tour="menu-trigger-mobile"]'
}

// Shared visual/behavioural defaults for every onboarding tour — themed via
// the app's existing CSS variables (app/globals.css) so it matches light/dark
// mode instead of driver.js's default black-and-white look.
export const BASE_TOUR_CONFIG: Config = {
  animate: true,
  showProgress: true,
  allowClose: true,
  overlayOpacity: 0.6,
  popoverClass: 'icfd-tour-popover',
  nextBtnText: 'Next',
  doneBtnText: 'Got it',
}
