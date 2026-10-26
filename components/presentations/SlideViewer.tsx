'use client'

import { useEffect, useRef, useState } from 'react'
import { CaretLeft, CaretRight, ArrowsOut, ArrowsIn, NotePencil } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { mergeStyle } from '@/lib/presentations/mergeStyle'
import { LAYOUT_FIELDS, type Layout, type Page, type PresentationTemplate, type Style } from '@/lib/presentations/types'

const FONT_FAMILY_CLASS: Record<NonNullable<Style['font_family']>, string> = {
  sans: 'font-sans', serif: 'font-serif', mono: 'font-mono',
}
const HEADING_SIZE_CLASS: Record<NonNullable<Style['heading_font_size']>, string> = {
  sm: 'text-lg', md: 'text-xl', lg: 'text-2xl', xl: 'text-4xl',
}
const BODY_SIZE_CLASS: Record<NonNullable<Style['body_font_size']>, string> = {
  sm: 'text-sm', md: 'text-base', lg: 'text-lg',
}
const TEXT_ALIGN_CLASS: Record<NonNullable<Style['text_align']>, string> = {
  left: 'text-left', center: 'text-center', right: 'text-right',
}

function boxToCss(box: Style['padding']): string | undefined {
  if (!box) return undefined
  return `${box.top}px ${box.right}px ${box.bottom}px ${box.left}px`
}

function PageContentView({ page, layout, style, fullscreen }: { page: Page; layout: Layout; style: Style; fullscreen: boolean }) {
  const headingClass = cn('font-bold mb-4', HEADING_SIZE_CLASS[style.heading_font_size ?? (fullscreen ? 'xl' : 'md')])
  const bodyClass = cn('leading-relaxed', BODY_SIZE_CLASS[style.body_font_size ?? (fullscreen ? 'lg' : 'sm')])
  const { content } = page
  const fields = LAYOUT_FIELDS[layout] ?? LAYOUT_FIELDS['title-bullets']
  const show = (field: keyof typeof content) => fields.includes(field)

  switch (layout) {
    case 'title-only':
      return show('heading') && content.heading ? <h2 className={headingClass}>{content.heading}</h2> : null
    case 'quote':
      return (
        <blockquote className={cn('italic', bodyClass)}>
          “{show('quote') && content.quote}”
          {show('attribution') && content.attribution && <footer className="mt-3 not-italic text-sm opacity-70">— {content.attribution}</footer>}
        </blockquote>
      )
    case 'full-image':
      return (
        <div className="flex flex-col gap-3">
          {show('heading') && content.heading && <h2 className={headingClass}>{content.heading}</h2>}
          {show('image_url') && content.image_url && (
            // eslint-disable-next-line @next/next/no-img-element -- arbitrary admin-authored URL, not a static/optimizable asset
            <img src={content.image_url} alt={content.heading ?? ''} className="max-h-[60vh] w-full rounded-xl object-contain" />
          )}
        </div>
      )
    case 'title-body':
      return (
        <div>
          {show('heading') && content.heading && <h2 className={headingClass}>{content.heading}</h2>}
          {show('body') && content.body && <p className={bodyClass}>{content.body}</p>}
        </div>
      )
    case 'two-column':
      return (
        <div>
          {show('heading') && content.heading && <h2 className={headingClass}>{content.heading}</h2>}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {show('bullets') && content.bullets && content.bullets.length > 0 && (
              <ul className={cn('list-disc pl-5 space-y-2', bodyClass)}>
                {content.bullets.map((b, i) => <li key={i}>{b}</li>)}
              </ul>
            )}
            {show('body') && content.body && <p className={bodyClass}>{content.body}</p>}
          </div>
        </div>
      )
    case 'title-bullets':
    default:
      return (
        <div>
          {show('heading') && content.heading && <h2 className={headingClass}>{content.heading}</h2>}
          {show('bullets') && content.bullets && content.bullets.length > 0 && (
            <ul className={cn('list-disc pl-5', fullscreen ? 'space-y-4' : 'space-y-2.5')}>
              {content.bullets.map((b, i) => <li key={i} className={bodyClass}>{b}</li>)}
            </ul>
          )}
        </div>
      )
  }
}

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
  const template = page ? templates[page.template_id] : undefined
  const style = mergeStyle(template?.default_style, page?.style)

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
        style={{
          backgroundColor: style.background_color,
          color: style.text_color,
          padding: boxToCss(style.padding),
          margin: boxToCss(style.margin),
        }}
        className={cn(
          'relative rounded-2xl border border-border bg-card p-8 min-h-[320px] flex flex-col justify-center shadow-sm',
          isFullscreen && 'min-h-[60vh] p-16',
          FONT_FAMILY_CLASS[style.font_family ?? 'sans'],
          TEXT_ALIGN_CLASS[style.text_align ?? 'left'],
          transitionClass,
        )}
      >
        <button
          onClick={toggleFullscreen}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        >
          {isFullscreen ? <ArrowsIn weight="light" size={16} /> : <ArrowsOut weight="light" size={16} />}
        </button>

        <PageContentView page={page} layout={template?.layout ?? 'title-bullets'} style={style} fullscreen={isFullscreen} />
      </div>

      {presenterMode && page.notes && (
        <div className="rounded-xl border border-dashed border-border bg-muted/40 p-3">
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
    </div>
  )
}
