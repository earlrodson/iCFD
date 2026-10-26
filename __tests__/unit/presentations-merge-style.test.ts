import { describe, it, expect } from 'vitest'
import { mergeStyle } from '@/lib/presentations/mergeStyle'

describe('mergeStyle', () => {
  it('returns an empty object when both template default and page override are empty', () => {
    expect(mergeStyle(undefined, undefined)).toEqual({})
    expect(mergeStyle({}, {})).toEqual({})
  })

  it('falls back to the template default for keys the page does not override', () => {
    const result = mergeStyle({ background_color: '#fff', text_color: '#000' }, undefined)
    expect(result).toEqual({ background_color: '#fff', text_color: '#000' })
  })

  it('lets the page override win per-key over the template default', () => {
    const result = mergeStyle(
      { background_color: '#fff', text_color: '#000' },
      { background_color: '#111' },
    )
    expect(result).toEqual({ background_color: '#111', text_color: '#000' })
  })

  it('merges disjoint keys from both sources', () => {
    const result = mergeStyle({ background_color: '#fff' }, { text_align: 'center' })
    expect(result).toEqual({ background_color: '#fff', text_align: 'center' })
  })

  it('merges padding/margin per-side instead of replacing the whole box', () => {
    const result = mergeStyle(
      { padding: { top: 16, right: 16, bottom: 16, left: 16 } },
      { padding: { top: 32, right: 0, bottom: 0, left: 0 } },
    )
    expect(result.padding).toEqual({ top: 32, right: 0, bottom: 0, left: 0 })
  })

  it('inherits the template default for sides the page override omits', () => {
    const result = mergeStyle(
      { padding: { top: 16, right: 16, bottom: 16, left: 16 } },
      { padding: { top: 32 } as never },
    )
    expect(result.padding).toEqual({ top: 32, right: 16, bottom: 16, left: 16 })
  })
})
