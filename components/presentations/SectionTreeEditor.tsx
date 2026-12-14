'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { SectionRootDisplay } from './SectionDisplay'
import { readDraggedBlockKind } from './ComponentPalette'
import { collectLeaves } from '@/lib/presentations/sections'
import type { BlockKind, Page, PresentationTemplate, SectionLeaf } from '@/lib/presentations/types'

const EMPTY_PAGE: Page = { template_id: '', leaves: {} }

interface SectionTreeEditorProps {
  template: Pick<PresentationTemplate, 'root'>
  page?: Page                              // real page content for the page-content editor;
                                            // omitted (uses EMPTY_PAGE) for the template structure editor
  selectedLeafId: string | null
  // null blockId = the section itself is selected (structural controls only); a blockId selects
  // one specific component (that component's own small properties popup only).
  selectedBlockId: string | null
  onSelect: (leafId: string | null, blockId: string | null) => void
  renderToolbar: (leafId: string, leaf: SectionLeaf, blockId: string | null) => React.ReactNode
  // Dropping a ComponentPalette item onto an existing section adds it there; dropping onto empty
  // canvas space (bubbles up past every leaf, which stop propagation on their own drop) creates a
  // new section with it. Both omitted disables drag-and-drop entirely (e.g. a read-only preview).
  onDropBlock?: (leafId: string, kind: BlockKind) => void
  onDropNewSection?: (kind: BlockKind) => void
}

// Shared recursive-tree editing shell: renders the template's sections via SectionDisplay (the
// same renderer the live viewer uses — see components/presentations/SectionDisplay.tsx), adds
// click-to-select, and shows a floating toolbar (portal + fixed positioning, same technique
// proven for the admin nav submenu in app/admin/layout.tsx) anchored to the selected leaf. The
// toolbar's content is supplied by the caller via renderToolbar — the template editor shows
// kind/required/style/split controls, the page editor shows content/style controls.
export default function SectionTreeEditor({ template, page, selectedLeafId, selectedBlockId, onSelect, renderToolbar, onDropBlock, onDropNewSection }: SectionTreeEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [toolbarPos, setToolbarPos] = useState<{ left: number; top: number } | null>(null)
  const [canvasDragOver, setCanvasDragOver] = useState(false)
  const leavesById = collectLeaves(template.root)

  // Deliberately depends on selectedLeafId only, not `template` — a resize slider mutates
  // `template.root` on every drag tick, and re-running a synchronous getBoundingClientRect() +
  // layout read that often was congesting the main thread badly enough that the section boxes'
  // own resize only visibly caught up once the drag stopped. The toolbar only needs to move when
  // selection changes; it doesn't need to track a box's size pixel-perfectly while it's resizing.
  useEffect(() => {
    if (!selectedLeafId) { setToolbarPos(null); return }
    const el = containerRef.current?.querySelector(`[data-leaf-id="${CSS.escape(selectedLeafId)}"]`)
    if (!el) { setToolbarPos(null); return }
    const rect = el.getBoundingClientRect()
    setToolbarPos({ left: rect.left, top: rect.bottom + 6 })
  }, [selectedLeafId])

  const selectedLeaf = selectedLeafId ? leavesById.get(selectedLeafId) : undefined

  return (
    <div
      ref={containerRef}
      onClick={() => onSelect(null, null)}
      onDragOver={onDropNewSection ? (e) => { e.preventDefault(); setCanvasDragOver(true) } : undefined}
      onDragLeave={onDropNewSection ? () => setCanvasDragOver(false) : undefined}
      onDrop={onDropNewSection ? (e) => {
        e.preventDefault(); setCanvasDragOver(false)
        const kind = readDraggedBlockKind(e)
        if (kind) onDropNewSection(kind)
      } : undefined}
      className={cn(
        'flex min-h-[220px] flex-col rounded-2xl border border-border bg-card p-4 transition-colors',
        canvasDragOver && 'border-dashed border-primary bg-primary/5',
      )}
    >
      {/* flex-1 (not h-full) — a flex child only fills remaining space via its own flex-basis,
          not by inheriting a percentage height from an auto-height flex parent. */}
      <div className="min-h-0 flex-1">
        <SectionRootDisplay
          template={template}
          page={page ?? EMPTY_PAGE}
          fullscreen={false}
          onLeafClick={(leafId) => onSelect(leafId, null)}
          onBlockClick={(leafId, blockId) => onSelect(leafId, blockId)}
          selectedLeafId={selectedLeafId ?? undefined}
          selectedBlockId={selectedBlockId ?? undefined}
          showStructure
          onDropBlock={onDropBlock}
        />
      </div>
      {selectedLeaf && toolbarPos && typeof document !== 'undefined' && createPortal(
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed z-40 w-60 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card p-2.5 shadow-lg"
          style={{ left: toolbarPos.left, top: toolbarPos.top }}
        >
          <button
            onClick={() => onSelect(null, null)}
            className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            title="Close"
          >
            <X weight="light" size={12} />
          </button>
          <div className="pr-5">
            {renderToolbar(selectedLeaf.id, selectedLeaf, selectedBlockId)}
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
