import { describe, it, expect, beforeEach } from 'vitest'
import {
  hasSeenVisitorTour,
  markVisitorTourSeen,
  hasSeenLoggedInTour,
  markLoggedInTourSeen,
} from '@/lib/onboarding/tourFlags'

beforeEach(() => {
  localStorage.clear()
})

describe('visitor tour flag', () => {
  it('is unseen by default', () => {
    expect(hasSeenVisitorTour()).toBe(false)
  })

  it('is seen after marking', () => {
    markVisitorTourSeen()
    expect(hasSeenVisitorTour()).toBe(true)
  })
})

describe('logged-in tour flag', () => {
  it('is unseen by default for a given user', () => {
    expect(hasSeenLoggedInTour('user-1')).toBe(false)
  })

  it('is seen only for the user it was marked for', () => {
    markLoggedInTourSeen('user-1')
    expect(hasSeenLoggedInTour('user-1')).toBe(true)
    expect(hasSeenLoggedInTour('user-2')).toBe(false)
  })
})
