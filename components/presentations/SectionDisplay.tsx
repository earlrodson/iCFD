'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { mergeStyle } from '@/lib/presentations/mergeStyle'
import { readDraggedBlockKind } from './ComponentPalette'
import {
  isSectionLeaf,
  type Block, type BlockKind, type Page, type PresentationTemplate, type SectionNode, type Style,
} from '@/lib/presentations/types'

export const FONT_FAMILY_CLASS: Record<NonNullable<Style['font_family']>, string> = {
  sans: 'font-sans', serif: 'font-serif', mono: 'font-mono',
}
export const TEXT_ALIGN_CLASS: Record<NonNullable<Style['text_align']>, string> = {
  left: 'text-left', center: 'text-center', right: 'text-right',
}

// Numeric px default (not a preset the admin picks from) — one size per block regardless of
// content kind, not a separate heading/body split.
const DEFAULT_FONT_SIZE_PX = 18
const DEFAULT_FONT_SIZE_PX_FULLSCREEN = 30

export function boxToCss(box: Style['padding']): string | undefined {
  if (!box) return undefined
  return `${box.top}px ${box.right}px ${box.bottom}px ${box.left}px`
}

function BlockDisplay({
  block, entry, fullscreen, editable, selected, onClick,
}: {
  block: Block
  entry: { content: Page['leaves'][string]['blocks'][string]['content']; style?: Style } | undefined
  fullscreen: boolean
  // editable: render a clickable placeholder for an empty block instead of nothing, so there's
  // always something to click to open its (small, component-scoped) properties popup.
  editable?: boolean
  selected?: boolean
  onClick?: (e: React.MouseEvent) => void
}) {
  const style = mergeStyle(block.default_style, entry?.style)
  const fontSize = style.font_size_px ?? (fullscreen ? DEFAULT_FONT_SIZE_PX_FULLSCREEN : DEFAULT_FONT_SIZE_PX)
  const textStyle = { fontSize: `${fontSize}px` }
  const content = entry?.content

  let inner: React.ReactNode = null
  if (content) {
    switch (content.kind) {
      case 'text':
        inner = content.value ? <p className="font-bold" style={textStyle}>{content.value}</p> : null
        break
      case 'bullets':
        inner = content.items.length > 0 ? (
          <ul className={cn('list-disc pl-5', fullscreen ? 'space-y-4' : 'space-y-2.5')} style={textStyle}>
            {content.items.map((b, i) => <li key={i} className="leading-relaxed">{b}</li>)}
          </ul>
        ) : null
        break
      case 'image':
        inner = content.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- arbitrary admin-authored URL, not a static/optimizable asset
          <img src={content.url} alt="" className="max-h-[60vh] w-full rounded-xl object-contain" />
        ) : null
        break
      case 'video':
        inner = content.url ? (
          <video src={content.url} controls className="max-h-[60vh] w-full rounded-xl" />
        ) : null
        break
      case 'audio':
        inner = content.url ? <audio src={content.url} controls className="w-full" /> : null
        break
      case 'quote':
        inner = content.text ? (
          <blockquote className="italic leading-relaxed" style={textStyle}>
            “{content.text}”
            {content.attribution && <footer className="mt-3 not-italic text-sm opacity-70">— {content.attribution}</footer>}
          </blockquote>
        ) : null
        break
    }
  }

  if (!inner) {
    if (!editable) return null
    inner = (
      <div className="rounded-lg border border-dashed border-border/60 px-3 py-4 text-center text-[11px] text-muted-foreground">
        Empty {block.kind}
      </div>
    )
  }

  return (
    <div
      onClick={onClick}
      style={{
        backgroundColor: style.background_color,
        color: style.text_color,
        padding: boxToCss(style.padding),
        margin: boxToCss(style.margin),
      }}
      className={cn(
        FONT_FAMILY_CLASS[style.font_family ?? 'sans'], TEXT_ALIGN_CLASS[style.text_align ?? 'left'],
        editable && 'rounded-lg transition-shadow',
        onClick && 'cursor-pointer',
        selected && 'ring-2 ring-primary ring-offset-1',
      )}
    >
      {inner}
    </div>
  )
}

interface SectionDisplayProps {
  node: SectionNode
  page: Page
  fullscreen: boolean
  // Clicking the section's own chip/background (not a specific component) selects the section
  // itself, for structural controls only (size/split/remove) — never shows component properties.
  onLeafClick?: (leafId: string) => void
  // Clicking a specific rendered component selects just that component, for its own small
  // properties popup — this is what should open on click, not every component in the section.
  onBlockClick?: (leafId: string, blockId: string) => void
  selectedLeafId?: string
  selectedBlockId?: string
  // Shows the section's boundary/min-height/block-kind label regardless of whether it's
  // clickable — used by the template editor canvas AND the read-only template list preview, so
  // an empty section (no content yet) still visibly renders as a box, not nothing. The live
  // viewer (real content, no chrome wanted) leaves this false.
  showStructure?: boolean
  // Accepts a component dragged from ComponentPalette dropped onto this leaf — adds it as a new
  // stacked block in that section. Omit to disable drop targets (the live viewer never sets this).
  onDropBlock?: (leafId: string, kind: BlockKind) => void
}

// Recursive section-tree renderer, used by the live viewer (SlideViewer), the template editor
// canvas, and the read-only template preview, so there is exactly one implementation of "what
// does this layout look like" — showStructure/onLeafClick/selectedLeafId layer editor-only
// behavior on top, nothing else differs. A leaf (section) renders its blocks stacked vertically —
// a section can hold more than one component (e.g. a text block plus an image block).
export function SectionDisplay({
  node, page, fullscreen, onLeafClick, onBlockClick, selectedLeafId, selectedBlockId, showStructure = false, onDropBlock,
}: SectionDisplayProps) {
  const [dragOver, setDragOver] = useState(false)

  if (!isSectionLeaf(node)) {
    return (
      <div className={cn('flex gap-3 h-full w-full', node.direction === 'row' ? 'flex-row' : 'flex-col')}>
        {node.children.map((child) => (
          <div key={child.node.id} style={{ flexBasis: `${child.size}%` }} className="min-w-0 min-h-0">
            <SectionDisplay
              node={child.node} page={page} fullscreen={fullscreen}
              onLeafClick={onLeafClick} onBlockClick={onBlockClick}
              selectedLeafId={selectedLeafId} selectedBlockId={selectedBlockId}
              showStructure={showStructure} onDropBlock={onDropBlock}
            />
          </div>
        ))}
      </div>
    )
  }

  const leafEntry = page.leaves[node.id]
  const isSelected = selectedLeafId === node.id

  return (
    <div
      data-leaf-id={node.id}
      onDragOver={onDropBlock ? (e) => { e.preventDefault(); e.stopPropagation(); setDragOver(true) } : undefined}
      onDragLeave={onDropBlock ? () => setDragOver(false) : undefined}
      onDrop={onDropBlock ? (e) => {
        e.preventDefault(); e.stopPropagation(); setDragOver(false)
        const kind = readDraggedBlockKind(e)
        if (kind) onDropBlock(node.id, kind)
      } : undefined}
      className={cn(
        'relative flex h-full w-full flex-col justify-center gap-2',
        showStructure && [
          'min-h-[64px] rounded-lg border-2 border-dashed p-3 transition-colors',
          isSelected ? 'border-solid border-primary bg-primary/10' : 'border-border/60 bg-muted/20',
        ],
        dragOver && 'border-solid border-primary bg-primary/15',
      )}
    >
      {showStructure && (
        <span
          onClick={onLeafClick ? (e) => { e.stopPropagation(); onLeafClick(node.id) } : undefined}
          className={cn(
            'absolute left-1.5 top-1.5 rounded bg-background/90 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground',
            onLeafClick && 'cursor-pointer hover:bg-primary/10 hover:text-primary',
          )}
          title="Section size/split controls"
        >
          {node.blocks.map((b) => b.kind + (b.required ? '*' : '')).join(' + ')}
        </span>
      )}
      {node.blocks.map((block) => (
        <BlockDisplay
          key={block.id}
          block={block}
          entry={leafEntry?.blocks?.[block.id]}
          fullscreen={fullscreen}
          editable={showStructure}
          selected={selectedLeafId === node.id && selectedBlockId === block.id}
          onClick={onBlockClick ? (e) => { e.stopPropagation(); onBlockClick(node.id, block.id) } : undefined}
        />
      ))}
    </div>
  )
}

export function SectionRootDisplay({
  template, page, fullscreen, onLeafClick, onBlockClick, selectedLeafId, selectedBlockId, showStructure = false, onDropBlock,
}: {
  template: Pick<PresentationTemplate, 'root'>
  page: Page
  fullscreen: boolean
  onLeafClick?: (leafId: string) => void
  onBlockClick?: (leafId: string, blockId: string) => void
  selectedLeafId?: string
  selectedBlockId?: string
  showStructure?: boolean
  onDropBlock?: (leafId: string, kind: BlockKind) => void
}) {
  return (
    <SectionDisplay
      node={template.root}
      page={page}
      fullscreen={fullscreen}
      onLeafClick={onLeafClick}
      onBlockClick={onBlockClick}
      selectedLeafId={selectedLeafId}
      selectedBlockId={selectedBlockId}
      showStructure={showStructure}
      onDropBlock={onDropBlock}
    />
  )
}
