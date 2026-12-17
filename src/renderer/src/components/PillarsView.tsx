import { Anchor, BookOpen, Download, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CATEGORY_ICONS, DEFAULT_ANCHORS, DEFAULT_CATEGORIES, MINERAL_PALETTE } from '@shared/defaults'
import { createId, formatMin, hexToRgba, parseTimeStr, toDateKey } from '@shared/time'
import type { Category, DailyAnchor, EnergyLevel, ExportRequest } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { CategoryIcon } from './CategoryIcon'

const ENERGY_LABELS: { value: EnergyLevel; label: string }[] = [
  { value: 'high', label: 'High Focus' },
  { value: 'restorative', label: 'Restorative' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'low', label: 'Low Energy' }
]

export function PillarsView() {
  const { categories, saveCategories, anchors, saveAnchors, selectedDate, showToast } = useDaymarkStore()
  const [drafts, setDrafts] = useState<Category[]>(categories)
  const [anchorDrafts, setAnchorDrafts] = useState<DailyAnchor[]>(anchors)

  useEffect(() => {
    setDrafts(categories)
  }, [categories])

  useEffect(() => {
    setAnchorDrafts(anchors)
  }, [anchors])
  const [newSubMap, setNewSubMap] = useState<Record<string, string>>({})
  const [exportScope, setExportScope] = useState<ExportRequest['scope']>('month')
  const [exporting, setExporting] = useState(false)

  const commit = async (next: Category[]) => {
    setDrafts(next)
    await saveCategories(next)
  }

  const updateCat = (id: string, patch: Partial<Category>) => {
    const next = drafts.map((c) => (c.id === id ? { ...c, ...patch } : c))
    void commit(next)
  }

  const addPillar = () => {
    const paletteChoice = MINERAL_PALETTE[drafts.length % MINERAL_PALETTE.length]
    const next: Category = {
      id: createId('cat'),
      name: 'New Pillar',
      color: paletteChoice.hex,
      icon: CATEGORY_ICONS[drafts.length % CATEGORY_ICONS.length],
      energy: 'neutral',
      subCategories: []
    }
    void commit([...drafts, next])
  }

  const removePillar = (id: string) => {
    if (drafts.length <= 1) return
    void commit(drafts.filter((c) => c.id !== id))
  }

  const addSub = (catId: string) => {
    const name = (newSubMap[catId] || '').trim()
    if (!name) return
    const next = drafts.map((c) =>
      c.id === catId
        ? { ...c, subCategories: [...c.subCategories, { id: createId('sub'), name }] }
        : c
    )
    setNewSubMap((m) => ({ ...m, [catId]: '' }))
    void commit(next)
  }

  const removeSub = (catId: string, subId: string) => {
    const next = drafts.map((c) =>
      c.id === catId
        ? { ...c, subCategories: c.subCategories.filter((s) => s.id !== subId) }
        : c
    )
    void commit(next)
  }

  const handleExport = async (format: ExportRequest['format']) => {
    setExporting(true)
    try {
      const value =
        exportScope === 'day'
          ? selectedDate
          : exportScope === 'month'
            ? selectedDate.slice(0, 7)
            : exportScope === 'year'
              ? selectedDate.slice(0, 4)
              : undefined
      const res = await window.daymark.exportArchive({ scope: exportScope, value, format })
      showToast(
        format === 'monograph'
          ? `Opened printable monograph (${res.dayCount} days)`
          : `Exported ${res.dayCount} days (${res.traceCount} traces) to ${format.toUpperCase()}`
      )
    } finally {
      setExporting(false)
    }
  }

  const addAnchor = () => {
    const next: DailyAnchor = {
      id: createId('anc'),
      startMin: 480,
      endMin: 510,
      title: 'Morning routine',
      categoryId: drafts[0]?.id || 'vitality',
      enabled: true
    }
    const list = [...anchorDrafts, next]
    setAnchorDrafts(list)
    void saveAnchors(list)
  }

  const updateAnchor = (id: string, patch: Partial<DailyAnchor>) => {
    const list = anchorDrafts.map((a) => (a.id === id ? { ...a, ...patch } : a))
    setAnchorDrafts(list)
    void saveAnchors(list)
  }

  const removeAnchor = (id: string) => {
    const list = anchorDrafts.filter((a) => a.id !== id)
    setAnchorDrafts(list)
    void saveAnchors(list)
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Header */}
      <div
        className="shrink-0 px-6 pt-5 pb-4 border-b flex flex-wrap items-center justify-between gap-4"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <h1 className="font-serif-editorial text-[24px] leading-tight text-[var(--ink-primary)]">
            Categories & Export
          </h1>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            Your life categories paint the 24-hour timeline & 365-day Mosaic, drive the automatic Circadian Energy Curve, and structure your local exports.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void commit(DEFAULT_CATEGORIES)
              setAnchorDrafts(DEFAULT_ANCHORS)
              void saveAnchors(DEFAULT_ANCHORS)
              showToast('Applied Research & Life categories & anchors preset')
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            style={{ borderColor: 'var(--border-hairline)' }}
            title="Apply curated Research & Life pillars + anchors (keeps existing trace colors intact)"
          >
            <RotateCcw size={13} />
            <span>Apply Curated Preset</span>
          </button>
          <button
            type="button"
            onClick={addPillar}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
          >
            <Plus size={14} />
            <span>Add Category</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-6 py-5 grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left 2 cols: Pillar Cards */}
        <div className="xl:col-span-2 space-y-3.5">
          {drafts.map((cat) => (
            <div
              key={cat.id}
              className="p-4 rounded-2xl border space-y-3.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                boxShadow: 'var(--shadow-subtle)'
              }}
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: hexToRgba(cat.color, 0.16), color: cat.color }}
                >
                  <CategoryIcon name={cat.icon} size={17} />
                </div>

                <input
                  value={cat.name}
                  onChange={(e) => updateCat(cat.id, { name: e.target.value })}
                  className="flex-1 bg-transparent text-[15px] font-medium outline-none selectable border-b border-transparent focus:border-[var(--border-strong)] pb-0.5"
                />

                <select
                  value={cat.energy}
                  onChange={(e) => updateCat(cat.id, { energy: e.target.value as EnergyLevel })}
                  className="px-2.5 py-1 rounded-lg border text-xs outline-none cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                >
                  {ENERGY_LABELS.map((el) => (
                    <option key={el.value} value={el.value}>
                      Energy: {el.label}
                    </option>
                  ))}
                </select>

                {drafts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removePillar(cat.id)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--ink-tertiary)] hover:text-[#B85D3B] hover:bg-[var(--accent-meridian-soft)] cursor-pointer"
                    title="Remove pillar"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>

              {/* Mineral Pigment Swatches & Icon Picker */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-1.5">
                  {MINERAL_PALETTE.map((swatch) => (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => updateCat(cat.id, { color: swatch.hex })}
                      title={swatch.name}
                      className="w-5 h-5 rounded-full transition-transform hover:scale-110 cursor-pointer"
                      style={{
                        backgroundColor: swatch.hex,
                        boxShadow: cat.color === swatch.hex ? '0 0 0 2px var(--bg-surface), 0 0 0 3.5px var(--ink-primary)' : 'none'
                      }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1 flex-wrap">
                  {CATEGORY_ICONS.map((iconName) => {
                    const active = cat.icon === iconName
                    return (
                      <button
                        key={iconName}
                        type="button"
                        onClick={() => updateCat(cat.id, { icon: iconName })}
                        className="w-6 h-6 rounded-md flex items-center justify-center border transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active ? hexToRgba(cat.color, 0.16) : 'transparent',
                          borderColor: active ? cat.color : 'transparent',
                          color: active ? cat.color : 'var(--ink-tertiary)'
                        }}
                      >
                        <CategoryIcon name={iconName} size={12} />
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Sub-categories */}
              <div className="pt-2 border-t flex items-center gap-1.5 flex-wrap" style={{ borderColor: 'var(--border-hairline)' }}>
                {cat.subCategories.map((sub) => (
                  <span
                    key={sub.id}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] border"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--ink-secondary)'
                    }}
                  >
                    {sub.name}
                    <button
                      type="button"
                      onClick={() => removeSub(cat.id, sub.id)}
                      className="hover:text-[var(--ink-primary)] cursor-pointer"
                    >
                      <X size={10} />
                    </button>
                  </span>
                ))}
                <input
                  value={newSubMap[cat.id] || ''}
                  onChange={(e) => setNewSubMap((m) => ({ ...m, [cat.id]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addSub(cat.id)
                    }
                  }}
                  placeholder="+ Add sub-pillar"
                  className="px-2 py-0.5 text-[11px] bg-transparent outline-none w-28 selectable"
                />
              </div>
            </div>
          ))}
        </div>

        {/* Right col: Daily Anchors Editor + One-Click Local Export Center */}
        <div className="space-y-4">
          {/* Daily Anchors Card */}
          <div
            className="p-5 rounded-2xl border space-y-3.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Anchor size={14} style={{ color: 'var(--accent-meridian)' }} />
                <h2 className="font-serif-editorial text-[21px] leading-none text-[var(--ink-primary)]">
                  Daily Anchors
                </h2>
              </div>
              <button
                type="button"
                onClick={addAnchor}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] hover:bg-[var(--bg-subtle)] cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <Plus size={11} />
                <span>Add</span>
              </button>
            </div>
            <p className="text-[11.5px] leading-relaxed text-[var(--ink-secondary)]">
              Recurring anchors (like Sleep or Walk) you can stamp onto any day in one click from the Today header.
            </p>

            <div className="space-y-2">
              {anchorDrafts.map((anc) => (
                <div
                  key={anc.id}
                  className="p-2.5 rounded-xl border space-y-2"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={anc.enabled}
                      onChange={(e) => updateAnchor(anc.id, { enabled: e.target.checked })}
                      className="accent-[#DF8B62] cursor-pointer"
                    />
                    <input
                      value={anc.title}
                      onChange={(e) => updateAnchor(anc.id, { title: e.target.value })}
                      className="flex-1 min-w-0 bg-transparent text-xs font-medium outline-none selectable"
                    />
                    <button
                      type="button"
                      onClick={() => removeAnchor(anc.id)}
                      className="text-[var(--ink-tertiary)] hover:text-[var(--accent-meridian)] cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      defaultValue={formatMin(anc.startMin)}
                      onBlur={(e) => {
                        const m = parseTimeStr(e.target.value)
                        if (m !== null && m < anc.endMin) updateAnchor(anc.id, { startMin: m })
                      }}
                      className="w-16 px-2 py-1 rounded-md border font-mono-horology text-[11px] outline-none selectable"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                    />
                    <span className="text-[10px] text-[var(--ink-tertiary)]">–</span>
                    <input
                      defaultValue={formatMin(anc.endMin)}
                      onBlur={(e) => {
                        const m = parseTimeStr(e.target.value)
                        if (m !== null && m > anc.startMin) updateAnchor(anc.id, { endMin: m })
                      }}
                      className="w-16 px-2 py-1 rounded-md border font-mono-horology text-[11px] outline-none selectable"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                    />
                    <select
                      value={anc.categoryId}
                      onChange={(e) => updateAnchor(anc.id, { categoryId: e.target.value })}
                      className="flex-1 min-w-0 px-2 py-1 rounded-md border text-[11px] outline-none cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                    >
                      {drafts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Export Archive Card */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <div>
              <h2 className="font-serif-editorial text-[21px] leading-none text-[var(--ink-primary)]">
                Export Local Archive
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                Generate a printable Monograph, Markdown journal, or spreadsheet CSV straight into your vault’s <span className="font-mono-horology">exports/</span> folder.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)]">
                Export Range
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'day', label: `Day (${selectedDate})` },
                    { id: 'month', label: `Month (${selectedDate.slice(0, 7)})` },
                    { id: 'year', label: `Year (${selectedDate.slice(0, 4)})` },
                    { id: 'all', label: `Entire Vault (${toDateKey().slice(0, 4)}…)` }
                  ] as { id: ExportRequest['scope']; label: string }[]
                ).map((item) => {
                  const active = exportScope === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setExportScope(item.id)}
                      className="px-2.5 py-2 rounded-xl border text-[11.5px] text-left transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                        borderColor: active ? 'var(--ink-primary)' : 'var(--border-hairline)',
                        color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                        fontWeight: active ? 500 : 400
                      }}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport('monograph')}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl text-xs font-medium transition-opacity disabled:opacity-40 cursor-pointer"
                style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
              >
                <span>Printable Keepsake Monograph (HTML → PDF)</span>
                <BookOpen size={14} />
              </button>

              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport('markdown')}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border text-xs font-medium hover:bg-[var(--bg-subtle)] transition-colors disabled:opacity-40 cursor-pointer"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
              >
                <span>Export Markdown Journal (.md)</span>
                <Download size={14} />
              </button>

              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport('csv')}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border text-xs font-medium hover:bg-[var(--bg-subtle)] transition-colors disabled:opacity-40 cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}
              >
                <span>Export Structured Ledger (.csv)</span>
                <Download size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
