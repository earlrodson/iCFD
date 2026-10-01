'use client'

const VISITOR_TOUR_KEY = 'icfd_tour_visitor_seen'
const LOGGED_IN_TOUR_KEY_PREFIX = 'icfd_tour_loggedin_seen_'

export function hasSeenVisitorTour(): boolean {
  try {
    return localStorage.getItem(VISITOR_TOUR_KEY) === '1'
  } catch {
    return true
  }
}

export function markVisitorTourSeen(): void {
  try {
    localStorage.setItem(VISITOR_TOUR_KEY, '1')
  } catch {
    // ignore (private browsing / storage disabled)
  }
}

export function hasSeenLoggedInTour(userId: string): boolean {
  try {
    return localStorage.getItem(LOGGED_IN_TOUR_KEY_PREFIX + userId) === '1'
  } catch {
    return true
  }
}

export function markLoggedInTourSeen(userId: string): void {
  try {
    localStorage.setItem(LOGGED_IN_TOUR_KEY_PREFIX + userId, '1')
  } catch {
    // ignore (private browsing / storage disabled)
  }
}
