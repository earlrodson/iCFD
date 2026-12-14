'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CaretLeft, CaretRight, ArrowsOut, ArrowsIn, NotePencil, MonitorPlay } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { SectionRootDisplay } from './SectionDisplay'
import { usePresenterWindow } from './usePresenterWindow'
import type { Page, PresentationTemplate } from '@/lib/presentations/types'

// Two-phase (entering -> settled) manual transition, since this project has no animation
// plugin installed — "entering" classes are applied on mount, then removed a frame later so
// the `transition-all` base class animates to the resting state.
const TRANSITION_FROM_CLASS: Record<NonNullable<Page['transition']>, string> = {
  none: '',
  fade: 'opacity-0',
  slide: 'opacity-0 translate-x-8',
  zoom: 'opacity-0 scale-95',
}

export default function SlideViewer({
  pages, templates, presenterMode = false,
}: {
  pages: Page[]
  templates: Record<string, PresentationTemplate>
  presenterMode?: boolean
}) {
  const [index, setIndex] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [notesOpen, setNotesOpen] = useState(true)
  const [entering, setEntering] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const page = pages[index]
  // A page either references a template by id, or carries its own inline `root` tree (no
  // template) — synthesize the same shape SectionRootDisplay expects either way.
  const template = page ? (page.template_id ? templates[page.template_id] : page.root ? { root: page.root } : undefined) : undefined
  const presenter = usePresenterWindow('Presenter notes')

  useEffect(() => {
    if ((page?.transition ?? 'none') === 'none') return
    setEntering(true)
    const frame = requestAnimationFrame(() => setEntering(false))
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally re-fires per index, not per page.transition
  }, [index])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(i + 1, pages.length - 1))
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(i - 1, 0))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pages.length])

  useEffect(() => {
    // Also fires on Escape, so this is the source of truth for isFullscreen,
    // not the toggle button click handler.
    function onFullscreenChange() {
      setIsFullscreen(document.fullscreenElement === containerRef.current)
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  async function toggleFullscreen() {
    if (document.fullscreenElement) {
      await document.exitFullscreen()
    } else {
      await containerRef.current?.requestFullscreen()
    }
  }

  const transitionClass = cn('transition-all duration-300', entering && TRANSITION_FROM_CLASS[page?.transition ?? 'none'])

  if (!page) {
    return <p className="py-12 text-center text-sm text-muted-foreground">This presentation has no pages.</p>
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        'flex flex-col gap-4 bg-background',
        isFullscreen && 'h-full justify-center px-8 py-6 md:px-24',
      )}
    >
      <div
        key={index}
        className={cn(
          'relative flex rounded-2xl border border-border bg-card p-8 min-h-[320px] shadow-sm',
          isFullscreen && 'min-h-[60vh] p-16',
          transitionClass,
        )}
      >
        <div className="absolute right-4 top-4 flex items-center gap-1">
          {presenterMode && (
            <button
              onClick={() => (presenter.popup ? presenter.close() : presenter.open())}
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-lg transition-colors',
                presenter.popup ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
              title={presenter.popup ? 'Close presenter view' : 'Open presenter view (speaker notes, separate window)'}
            >
              <MonitorPlay weight="light" size={16} />
            </button>
          )}
          <button
            onClick={toggleFullscreen}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <ArrowsIn weight="light" size={16} /> : <ArrowsOut weight="light" size={16} />}
          </button>
        </div>

        {template ? (
          <div className="min-w-0 flex-1">
            <SectionRootDisplay template={template} page={page} fullscreen={isFullscreen} />
          </div>
        ) : (
          <p className="flex-1 text-center text-sm text-muted-foreground">This page&apos;s template no longer exists.</p>
        )}
      </div>

      {presenterMode && page.notes && !presenter.popup && (
        <div
          className={cn(
            isFullscreen
              // A fixed overlay, not inline flow — in fullscreen the slide card alone
              // (min-h-[60vh] + p-16) can push inline content below the visible viewport with
              // no scroll container, silently hiding the notes panel entirely.
              ? 'fixed inset-x-6 bottom-6 z-10 max-h-[30vh] overflow-y-auto rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur'
              : 'rounded-xl border border-dashed border-border bg-muted/40 p-3',
          )}
        >
          <button
            onClick={() => setNotesOpen((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <NotePencil weight="light" size={14} /> Speaker notes {notesOpen ? '(hide)' : '(show)'}
          </button>
          {notesOpen && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{page.notes}</p>}
        </div>
      )}

      <div className="flex items-center justify-between">
        <button
          onClick={() => setIndex((i) => Math.max(i - 1, 0))}
          disabled={index === 0}
          className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors"
        >
          <CaretLeft weight="light" size={15} /> Prev
        </button>

        <div className="flex items-center gap-1.5">
          {pages.map((_, i) => (
            <button
              key={i}
              onClick={() => setIndex(i)}
              aria-label={`Go to page ${i + 1}`}
              className={cn(
                'h-1.5 rounded-full transition-all',
                i === index ? 'w-5 bg-primary' : 'w-1.5 bg-muted-foreground/30',
              )}
            />
          ))}
        </div>

        <button
          onClick={() => setIndex((i) => Math.min(i + 1, pages.length - 1))}
          disabled={index === pages.length - 1}
          className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors"
        >
          Next <CaretRight weight="light" size={15} />
        </button>
      </div>

      <p className="text-center text-xs text-muted-foreground">
        {index + 1} / {pages.length}
      </p>

      {presenter.popup && presenter.container && createPortal(
        <div className="flex min-h-screen flex-col gap-3 bg-background p-4 text-foreground">
          <p className="text-xs font-semibold text-muted-foreground">Presenter view — slide {index + 1} / {pages.length}</p>
          <div className="flex-1 overflow-y-auto rounded-xl border border-border bg-muted/30 p-4">
            <p className="mb-2 text-sm font-semibold text-foreground">Speaker notes</p>
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">
              {page.notes || 'No notes for this slide.'}
            </p>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => setIndex((i) => Math.max(i - 1, 0))}
              disabled={index === 0}
              className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors"
            >
              <CaretLeft weight="light" size={15} /> Prev
            </button>
            <button
              onClick={() => setIndex((i) => Math.min(i + 1, pages.length - 1))}
              disabled={index === pages.length - 1}
              className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors"
            >
              Next <CaretRight weight="light" size={15} />
            </button>
          </div>
        </div>,
        presenter.container,
      )}
    </div>
  )
}
