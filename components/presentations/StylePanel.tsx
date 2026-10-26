'use client'

import { FONT_FAMILIES, FONT_SIZES, TEXT_ALIGNS, type BoxSpacing, type Style } from '@/lib/presentations/types'

const SPACING_SIDES: (keyof BoxSpacing)[] = ['top', 'right', 'bottom', 'left']

function SpacingInputs({
  label, value, inherited, onChange,
}: {
  label: string
  value: BoxSpacing | undefined
  inherited: BoxSpacing | undefined
  onChange: (next: BoxSpacing | undefined) => void
}) {
  function setSide(side: keyof BoxSpacing, raw: string) {
    const base: BoxSpacing = value ?? inherited ?? { top: 0, right: 0, bottom: 0, left: 0 }
    const n = raw === '' ? 0 : Number(raw)
    onChange({ ...base, [side]: Number.isFinite(n) ? n : 0 })
  }

  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-muted-foreground">{label} (px)</label>
      <div className="grid grid-cols-4 gap-1.5">
        {SPACING_SIDES.map((side) => (
          <input
            key={side}
            type="number"
            min={0}
            value={value?.[side] ?? ''}
            placeholder={String(inherited?.[side] ?? 0)}
            onChange={(e) => setSide(side, e.target.value)}
            title={side}
            className="field px-2 py-1.5 text-xs"
          />
        ))}
      </div>
    </div>
  )
}

export default function StylePanel({
  value, onChange, inheritedFrom,
}: {
  value: Style
  onChange: (next: Style) => void
  inheritedFrom?: Style
}) {
  function set<K extends keyof Style>(key: K, next: Style[K] | undefined) {
    const copy = { ...value }
    if (next === undefined || next === '') delete copy[key]
    else copy[key] = next
    onChange(copy)
  }

  return (
    <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-muted/30 p-3">
      <div>
        <label className="mb-1 block text-xs font-medium text-muted-foreground">Background color</label>
        <input
          type="color"
          value={value.background_color ?? inheritedFrom?.background_color ?? '#ffffff'}
          onChange={(e) => set('background_color', e.target.value)}
          className="h-8 w-full rounded-lg border border-border"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-muted-foreground">Text color</label>
        <input
          type="color"
          value={value.text_color ?? inheritedFrom?.text_color ?? '#000000'}
          onChange={(e) => set('text_color', e.target.value)}
          className="h-8 w-full rounded-lg border border-border"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-muted-foreground">Heading size</label>
        <select
          value={value.heading_font_size ?? ''}
          onChange={(e) => set('heading_font_size', e.target.value ? (e.target.value as Style['heading_font_size']) : undefined)}
          className="field text-xs"
        >
          <option value="">{inheritedFrom?.heading_font_size ?? 'md'} (inherited)</option>
          {FONT_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-muted-foreground">Body size</label>
        <select
          value={value.body_font_size ?? ''}
          onChange={(e) => set('body_font_size', e.target.value ? (e.target.value as Style['body_font_size']) : undefined)}
          className="field text-xs"
        >
          <option value="">{inheritedFrom?.body_font_size ?? 'sm'} (inherited)</option>
          {FONT_SIZES.filter((s) => s !== 'xl').map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-muted-foreground">Font family</label>
        <select
          value={value.font_family ?? ''}
          onChange={(e) => set('font_family', e.target.value ? (e.target.value as Style['font_family']) : undefined)}
          className="field text-xs"
        >
          <option value="">{inheritedFrom?.font_family ?? 'sans'} (inherited)</option>
          {FONT_FAMILIES.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-muted-foreground">Text align</label>
        <select
          value={value.text_align ?? ''}
          onChange={(e) => set('text_align', e.target.value ? (e.target.value as Style['text_align']) : undefined)}
          className="field text-xs"
        >
          <option value="">{inheritedFrom?.text_align ?? 'left'} (inherited)</option>
          {TEXT_ALIGNS.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      <SpacingInputs label="Padding" value={value.padding} inherited={inheritedFrom?.padding} onChange={(v) => set('padding', v)} />
      <SpacingInputs label="Margin" value={value.margin} inherited={inheritedFrom?.margin} onChange={(v) => set('margin', v)} />
    </div>
  )
}
