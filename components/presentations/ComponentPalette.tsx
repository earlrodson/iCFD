'use client'

import { TextAa, ImageSquare, FilmSlate, SpeakerHigh } from '@phosphor-icons/react'
import { ADDABLE_BLOCK_KINDS, type BlockKind } from '@/lib/presentations/types'

// Custom MIME type (not a built-in like text/plain) so drop targets elsewhere on the page never
// mistake an unrelated drag (e.g. browser text selection) for a component being added.
export const BLOCK_KIND_DRAG_MIME = 'application/x-icfd-block-kind'

const ICON: Record<(typeof ADDABLE_BLOCK_KINDS)[number], React.ReactNode> = {
  text: <TextAa weight="light" size={18} />,
  image: <ImageSquare weight="light" size={18} />,
  video: <FilmSlate weight="light" size={18} />,
  audio: <SpeakerHigh weight="light" size={18} />,
}

const LABEL: Record<(typeof ADDABLE_BLOCK_KINDS)[number], string> = {
  text: 'Text', image: 'Image', video: 'Video', audio: 'Audio',
}

export function readDraggedBlockKind(e: React.DragEvent): BlockKind | null {
  const kind = e.dataTransfer.getData(BLOCK_KIND_DRAG_MIME)
  return (ADDABLE_BLOCK_KINDS as readonly string[]).includes(kind) ? (kind as BlockKind) : null
}

// Shared sidebar used by both the template editor (defines a section's structure) and the page
// editor (when a page has its own inline tree, not bound to a template) — drag an item onto a
// section to add it there, or onto empty canvas space to create a new section with it.
export default function ComponentPalette() {
  return (
    <div className="space-y-2 rounded-2xl border border-border bg-card p-3">
      <p className="text-xs font-semibold text-muted-foreground">Add elements</p>
      <div className="space-y-1.5">
        {ADDABLE_BLOCK_KINDS.map((kind) => (
          <div
            key={kind}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(BLOCK_KIND_DRAG_MIME, kind)
              e.dataTransfer.effectAllowed = 'copy'
            }}
            className="flex cursor-grab items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:border-primary transition-colors active:cursor-grabbing"
          >
            {ICON[kind]}
            {LABEL[kind]}
          </div>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">Drag onto a section to add it there, or onto empty space for a new section.</p>
    </div>
  )
}
