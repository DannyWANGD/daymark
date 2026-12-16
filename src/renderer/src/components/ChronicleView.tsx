import { Calendar, Camera, ChevronLeft, ChevronRight, History, Search, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  addDays,
  formatDuration,
  formatEditorialDate,
  formatMin,
  formatShortDate,
  formatWeekdayShort,
  getWeekDates,
  getYearDateKeys,
  hexToRgba,
  toDateKey
} from '@shared/time'
import type { Category, DayRecord, MediaGalleryItem, SearchHit, TraceEntry } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { CategoryIcon } from './CategoryIcon'

type ChronicleTab = 'mosaic' | 'week' | 'gallery' | 'search'

interface MosaicHoverInfo {
  date: string
  minute: number
  headline: string
  trace: TraceEntry | null
  category: Category | null
  x: number
  y: number
}

const MONTH_LABELS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

export function ChronicleView() {
  const { selectedDate, selectDate, categories, settings, revision } = useDaymarkStore()
  const [tab, setTab] = useState<ChronicleTab>('mosaic')
  const [year, setYear] = useState(() => Number(selectedDate.slice(0, 4)) || new Date().getFullYear())
  const [weekAnchor, setWeekAnchor] = useState(selectedDate)
  const [yearDays, setYearDays] = useState<DayRecord[]>([])
  const [weekDays, setWeekDays] = useState<DayRecord[]>([])
  const [spotlightCatId, setSpotlightCatId] = useState<string | null>(null)
  const [hoverInfo, setHoverInfo] = useState<MosaicHoverInfo | null>(null)

  // Archive search & gallery state
  const [query, setQuery] = useState('')
  const [searchHits, setSearchHits] = useState<SearchHit[]>([])
  const [searching, setSearching] = useState(false)
  const [galleryItems, setGalleryItems] = useState<MediaGalleryItem[]>([])
  const [lightboxItem, setLightboxItem] = useState<MediaGalleryItem | null>(null)
  const [echoDays, setEchoDays] = useState<{ label: string; record: DayRecord }[]>([])

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [canvasWidth, setCanvasWidth] = useState(960)

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const todayKey = toDateKey()

  // Load year days for Mosaic & recent headlines
  useEffect(() => {
    let active = true
    void window.daymark.loadYearDays(year).then((days) => {
      if (active) setYearDays(days)
    })
    return () => {
      active = false
    }
  }, [year, revision])

  // Load week days for Week Tapestry
  const weekDates = useMemo(() => getWeekDates(weekAnchor), [weekAnchor])
  useEffect(() => {
    let active = true
    void window.daymark.loadDaysRange(weekDates[0], weekDates[6]).then((days) => {
      if (active) setWeekDays(days)
    })
    return () => {
      active = false
    }
  }, [weekDates[0], weekDates[6], revision])

  // Load Media Gallery items when gallery tab active
  useEffect(() => {
    if (tab !== 'gallery') return
    let active = true
    void window.daymark.listAllMedia().then((items) => {
      if (active) setGalleryItems(items)
    })
    return () => {
      active = false
    }
  }, [tab, revision])

  // Load real "On This Day / Echoes" (1 week ago, 1 month ago, 1 year ago)
  useEffect(() => {
    if (tab !== 'search') return
    let active = true
    const targets = [
      { label: 'One Week Ago', date: addDays(todayKey, -7) },
      { label: 'One Month Ago', date: addDays(todayKey, -30) },
      { label: 'One Year Ago', date: `${Number(todayKey.slice(0, 4)) - 1}${todayKey.slice(4)}` }
    ]
    void Promise.all(targets.map(async (t) => ({ label: t.label, record: await window.daymark.loadDay(t.date) }))).then(
      (results) => {
        if (active) {
          setEchoDays(results.filter((r) => r.record.traces.length > 0 || r.record.headline.trim()))
        }
      }
    )
    return () => {
      active = false
    }
  }, [tab, todayKey, revision])

  // Debounced full-text vault search
  useEffect(() => {
    if (!query.trim()) {
      setSearchHits([])
      return
    }
    setSearching(true)
    const id = setTimeout(() => {
      void window.daymark.searchVault(query).then((hits) => {
        setSearchHits(hits)
        setSearching(false)
      })
    }, 180)
    return () => clearTimeout(id)
  }, [query, revision])

  // Responsive canvas observer
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0].contentRect.width)
      if (w > 200) setCanvasWidth(w)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [tab])

  const yearDateKeys = useMemo(() => getYearDateKeys(year), [year])
  const dayByDate = useMemo(() => new Map(yearDays.map((d) => [d.date, d])), [yearDays])

  const LEFT_AXIS = 44
  const TOP_AXIS = 26
  const RIGHT_PAD = 12
  const BOTTOM_PAD = 14
  const MOSAIC_H = 384
  const CANVAS_H = TOP_AXIS + MOSAIC_H + BOTTOM_PAD

  // Render High-DPI 365x24h Annual Life Mosaic
  useEffect(() => {
    if (tab !== 'mosaic') return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.floor(canvasWidth * dpr)
    canvas.height = Math.floor(CANVAS_H * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const isDark = settings.theme === 'obsidian'
    const bgSurface = isDark ? '#252421' : '#FFFFFF'
    const emptyCol = isDark ? '#2E2C27' : '#EFECE4'
    const hairline = isDark ? 'rgba(236,228,214,0.10)' : '#E3DFD5'
    const textMuted = isDark ? '#989286' : '#8C877C'
    const accent = isDark ? '#DF8B62' : '#B85D3B'

    ctx.fillStyle = bgSurface
    ctx.fillRect(0, 0, canvasWidth, CANVAS_H)

    const plotW = Math.max(100, canvasWidth - LEFT_AXIS - RIGHT_PAD)
    const nDays = yearDateKeys.length
    const colW = plotW / nDays

    // Horizontal hour labels and subtle guide lines
    ctx.font = '10px "IBM Plex Mono", monospace'
    ctx.fillStyle = textMuted
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    for (const h of [0, 6, 12, 18, 24]) {
      const y = TOP_AXIS + (h / 24) * MOSAIC_H
      ctx.fillText(`${String(h).padStart(2, '0')}:00`, LEFT_AXIS - 8, y)
      ctx.strokeStyle = hairline
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(LEFT_AXIS, Math.round(y) + 0.5)
      ctx.lineTo(LEFT_AXIS + plotW, Math.round(y) + 0.5)
      ctx.stroke()
    }

    // Paint 365/366 day columns
    let lastMonth = ''
    for (let i = 0; i < nDays; i++) {
      const dateKey = yearDateKeys[i]
      const x = LEFT_AXIS + i * colW
      const drawW = Math.max(1.2, colW - (colW > 3 ? 0.6 : 0.15))

      const monthStr = dateKey.slice(5, 7)
      if (monthStr !== lastMonth) {
        lastMonth = monthStr
        const monthIdx = Number(monthStr) - 1
        // Month divider line
        if (i > 0) {
          ctx.strokeStyle = hairline
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(Math.round(x) + 0.5, TOP_AXIS - 4)
          ctx.lineTo(Math.round(x) + 0.5, TOP_AXIS + MOSAIC_H)
          ctx.stroke()
        }
        ctx.fillStyle = textMuted
        ctx.textAlign = 'left'
        ctx.textBaseline = 'bottom'
        ctx.fillText(MONTH_LABELS[monthIdx] || '', x + 3, TOP_AXIS - 7)
      }

      // Today marker dot above column
      if (dateKey === todayKey) {
        ctx.fillStyle = accent
        ctx.beginPath()
        ctx.arc(x + drawW / 2, TOP_AXIS - 4, 2.5, 0, Math.PI * 2)
        ctx.fill()
      }

      // Base column backdrop
      ctx.fillStyle = emptyCol
      ctx.fillRect(x, TOP_AXIS, drawW, MOSAIC_H)

      const record = dayByDate.get(dateKey)
      if (!record || record.traces.length === 0) continue

      for (const trace of record.traces) {
        const cat = catMap.get(trace.categoryId)
        const baseColor = cat?.color || '#4F6D8A'
        const y1 = TOP_AXIS + (trace.startMin / 1440) * MOSAIC_H
        const y2 = TOP_AXIS + (Math.max(trace.startMin + 10, trace.endMin) / 1440) * MOSAIC_H
        const h = Math.max(1.5, y2 - y1)

        if (spotlightCatId && trace.categoryId !== spotlightCatId) {
          ctx.fillStyle = hexToRgba(baseColor, isDark ? 0.14 : 0.12)
        } else {
          ctx.fillStyle = baseColor
        }
        ctx.fillRect(x, y1, drawW, h)
      }
    }

    // Active hover crosshair
    if (hoverInfo) {
      const idx = yearDateKeys.indexOf(hoverInfo.date)
      if (idx >= 0) {
        const hx = LEFT_AXIS + idx * colW + colW / 2
        const hy = TOP_AXIS + (hoverInfo.minute / 1440) * MOSAIC_H
        ctx.strokeStyle = accent
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(hx, TOP_AXIS)
        ctx.lineTo(hx, TOP_AXIS + MOSAIC_H)
        ctx.moveTo(LEFT_AXIS, hy)
        ctx.lineTo(LEFT_AXIS + plotW, hy)
        ctx.stroke()
      }
    }
  }, [tab, canvasWidth, yearDateKeys, dayByDate, catMap, spotlightCatId, settings.theme, hoverInfo, todayKey])

  const handleCanvasMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return
    const mx = e.clientX - rect.left
    const my = e.clientY - rect.top
    const plotW = Math.max(100, canvasWidth - LEFT_AXIS - RIGHT_PAD)
    if (mx < LEFT_AXIS || mx > LEFT_AXIS + plotW || my < TOP_AXIS || my > TOP_AXIS + MOSAIC_H) {
      setHoverInfo(null)
      return
    }
    const dayIdx = Math.min(
      yearDateKeys.length - 1,
      Math.max(0, Math.floor(((mx - LEFT_AXIS) / plotW) * yearDateKeys.length))
    )
    const minute = Math.min(1439, Math.max(0, Math.round(((my - TOP_AXIS) / MOSAIC_H) * 1440)))
    const date = yearDateKeys[dayIdx]
    const record = dayByDate.get(date)
    const trace =
      record?.traces.find((t) => minute >= t.startMin && minute <= Math.max(t.startMin + 10, t.endMin)) || null

    setHoverInfo({
      date,
      minute,
      headline: record?.headline || '',
      trace,
      category: trace ? catMap.get(trace.categoryId) || null : null,
      x: mx,
      y: my
    })
  }

  const handleCanvasClick = () => {
    if (hoverInfo) {
      void selectDate(hoverInfo.date, true)
    }
  }

  // Year summary figures
  const yearStats = useMemo(() => {
    let mins = 0
    let activeDays = 0
    for (const d of yearDays) {
      let dayM = 0
      for (const t of d.traces) {
        if (spotlightCatId && t.categoryId !== spotlightCatId) continue
        dayM += Math.max(0, t.endMin - t.startMin)
      }
      if (dayM > 0) {
        mins += dayM
        activeDays++
      }
    }
    return { mins, activeDays }
  }, [yearDays, spotlightCatId])

  const weekDayMap = useMemo(() => new Map(weekDays.map((d) => [d.date, d])), [weekDays])

  // "On This Day" & Recent Headlines for Archive tab when query is empty
  const recentNotableDays = useMemo(
    () =>
      [...yearDays]
        .filter((d) => d.headline.trim() || d.traces.length > 0)
        .reverse()
        .slice(0, 20),
    [yearDays]
  )

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Header */}
      <div
        className="shrink-0 px-6 pt-5 pb-4 border-b flex flex-wrap items-center justify-between gap-4"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <h1 className="font-serif-editorial text-[24px] leading-tight text-[var(--ink-primary)]">
            Chronicle
          </h1>
          <p className="mt-1.5 text-xs text-[var(--ink-secondary)]">
            Zoom out from a single hour to the tapestry of a year.
          </p>
        </div>

        <div
          className="flex items-center p-0.5 rounded-xl border text-xs"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)'
          }}
        >
          {(
            [
              { id: 'mosaic', label: '365 × 24h Mosaic' },
              { id: 'week', label: 'Week Tapestry' },
              { id: 'gallery', label: 'Memory Gallery' },
              { id: 'search', label: 'Search & Echoes' }
            ] as { id: ChronicleTab; label: string }[]
          ).map((item) => {
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="px-3.5 py-1.5 rounded-lg font-medium transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                  boxShadow: active ? 'var(--shadow-subtle)' : 'none'
                }}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {tab === 'mosaic' && (
          <>
            {/* Year Selector & Category Spotlight Filter */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setYear((y) => y - 1)}
                  className="w-7 h-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="font-serif-editorial text-[26px] px-1 text-[var(--ink-primary)]">
                  {year}
                </span>
                <button
                  type="button"
                  onClick={() => setYear((y) => y + 1)}
                  className="w-7 h-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <ChevronRight size={14} />
                </button>
                <span className="ml-3 font-mono-horology text-xs text-[var(--ink-secondary)]">
                  {formatDuration(yearStats.mins)} across {yearStats.activeDays} recorded{' '}
                  {yearStats.activeDays === 1 ? 'day' : 'days'}
                </span>
              </div>

              {/* Pillar Spotlight Pills */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setSpotlightCatId(null)}
                  className="px-2.5 py-1 rounded-full text-[11px] border transition-colors cursor-pointer"
                  style={{
                    backgroundColor: spotlightCatId === null ? 'var(--ink-primary)' : 'var(--bg-surface)',
                    borderColor: spotlightCatId === null ? 'var(--ink-primary)' : 'var(--border-hairline)',
                    color: spotlightCatId === null ? 'var(--bg-surface)' : 'var(--ink-secondary)'
                  }}
                >
                  All Pillars
                </button>
                {categories.map((cat) => {
                  const active = spotlightCatId === cat.id
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSpotlightCatId(active ? null : cat.id)}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] border transition-all cursor-pointer"
                      style={{
                        backgroundColor: active ? hexToRgba(cat.color, 0.18) : 'var(--bg-surface)',
                        borderColor: active ? cat.color : 'var(--border-hairline)',
                        color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                      }}
                    >
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cat.color }} />
                      <span>{cat.name}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* High-DPI 365x24h Mosaic Canvas Card */}
            <div
              ref={containerRef}
              className="rounded-2xl border p-4 relative overflow-hidden"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                boxShadow: 'var(--shadow-subtle)'
              }}
            >
              <canvas
                ref={canvasRef}
                onMouseMove={handleCanvasMove}
                onMouseLeave={() => setHoverInfo(null)}
                onClick={handleCanvasClick}
                style={{ width: '100%', height: CANVAS_H, display: 'block', cursor: 'pointer' }}
              />

              {/* Live Inspection Footer Strip */}
              <div
                className="mt-3 pt-3 border-t flex items-center justify-between gap-4 min-h-[40px]"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                {hoverInfo ? (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-horology text-xs font-medium text-[var(--ink-primary)] shrink-0">
                        {formatShortDate(hoverInfo.date)} · {formatMin(hoverInfo.minute)}
                      </span>
                      {hoverInfo.trace ? (
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: hoverInfo.category?.color || '#4F6D8A' }}
                          />
                          <span className="text-xs font-medium text-[var(--ink-primary)] truncate">
                            {hoverInfo.trace.title}
                          </span>
                          <span className="font-mono-horology text-[11px] text-[var(--ink-secondary)] shrink-0">
                            ({formatMin(hoverInfo.trace.startMin)}–{formatMin(hoverInfo.trace.endMin)})
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--ink-tertiary)]">
                          Quiet / unrecorded hour
                        </span>
                      )}
                    </div>
                    <span className="font-serif-editorial italic text-[15px] text-[var(--ink-secondary)] truncate max-w-[320px]">
                      {hoverInfo.headline || 'Click to open this day'}
                    </span>
                  </>
                ) : (
                  <p className="text-xs text-[var(--ink-tertiary)]">
                    Hover anywhere across the 365 vertical day-ribbons to inspect a moment · Click any column to open that day.
                  </p>
                )}
              </div>
            </div>
          </>
        )}

        {tab === 'week' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setWeekAnchor((d) => addDays(d, -7))}
                  className="w-7 h-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="font-serif-editorial text-[24px] px-1 text-[var(--ink-primary)]">
                  {formatShortDate(weekDates[0])} – {formatShortDate(weekDates[6])}
                </span>
                <button
                  type="button"
                  onClick={() => setWeekAnchor((d) => addDays(d, 7))}
                  className="w-7 h-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setWeekAnchor(todayKey)}
                className="px-3 py-1 rounded-full text-xs border hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                This Week
              </button>
            </div>

            <div
              className="rounded-2xl border overflow-hidden"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                boxShadow: 'var(--shadow-subtle)'
              }}
            >
              {/* Day headers */}
              <div
                className="grid border-b"
                style={{
                  gridTemplateColumns: '52px repeat(7, minmax(0, 1fr))',
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-elevated)'
                }}
              >
                <div />
                {weekDates.map((dk) => {
                  const rec = weekDayMap.get(dk)
                  const total = (rec?.traces || []).reduce((acc, t) => acc + Math.max(0, t.endMin - t.startMin), 0)
                  const isToday = dk === todayKey
                  return (
                    <button
                      key={dk}
                      type="button"
                      onClick={() => void selectDate(dk, true)}
                      className="px-2.5 py-3 text-left border-l hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="text-[11px] font-medium uppercase tracking-wider"
                          style={{ color: isToday ? 'var(--accent-meridian)' : 'var(--ink-tertiary)' }}
                        >
                          {formatWeekdayShort(dk)}
                        </span>
                        <span className="font-mono-horology text-[10px] text-[var(--ink-tertiary)]">
                          {total > 0 ? formatDuration(total) : '—'}
                        </span>
                      </div>
                      <div className="font-serif-editorial text-[20px] leading-tight text-[var(--ink-primary)] mt-0.5">
                        {formatShortDate(dk)}
                      </div>
                      {rec?.headline && (
                        <div className="text-[10.5px] italic text-[var(--ink-secondary)] truncate mt-0.5">
                          {rec.headline}
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>

              {/* 24h vertical week columns */}
              <div
                className="grid relative"
                style={{ gridTemplateColumns: '52px repeat(7, minmax(0, 1fr))', height: 576 }}
              >
                {/* Time ruler */}
                <div className="relative select-none">
                  {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => (
                    <span
                      key={h}
                      className="absolute right-2 -translate-y-1/2 font-mono-horology text-[10px] text-[var(--ink-tertiary)]"
                      style={{ top: `${(h / 24) * 100}%` }}
                    >
                      {`${String(h).padStart(2, '0')}:00`}
                    </span>
                  ))}
                </div>

                {weekDates.map((dk) => {
                  const rec = weekDayMap.get(dk)
                  return (
                    <div
                      key={dk}
                      onClick={() => void selectDate(dk, true)}
                      className="relative border-l cursor-pointer hover:bg-[var(--bg-elevated)]/40 transition-colors"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      {[6, 12, 18].map((h) => (
                        <div
                          key={h}
                          className="absolute left-0 right-0 h-px pointer-events-none"
                          style={{ top: `${(h / 24) * 100}%`, backgroundColor: 'var(--border-hairline)' }}
                        />
                      ))}

                      {(rec?.traces || []).map((t) => {
                        const cat = catMap.get(t.categoryId)
                        const color = cat?.color || '#4F6D8A'
                        const topPct = (t.startMin / 1440) * 100
                        const hPct = Math.max(1.2, ((t.endMin - t.startMin) / 1440) * 100)
                        return (
                          <div
                            key={t.id}
                            title={`${formatMin(t.startMin)}–${formatMin(t.endMin)} · ${t.title}`}
                            className="absolute left-1 right-1 rounded-md px-1.5 py-0.5 overflow-hidden border"
                            style={{
                              top: `${topPct}%`,
                              height: `${hPct}%`,
                              backgroundColor: hexToRgba(color, settings.theme === 'obsidian' ? 0.28 : 0.16),
                              borderColor: hexToRgba(color, 0.45),
                              borderLeftWidth: 3,
                              borderLeftColor: color
                            }}
                          >
                            <div className="text-[10px] font-medium truncate text-[var(--ink-primary)] leading-tight">
                              {t.title}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'gallery' && (
          <div className="space-y-4 pb-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
                <Camera size={14} style={{ color: 'var(--accent-meridian)' }} />
                <span>
                  {galleryItems.length} visual {galleryItems.length === 1 ? 'trace' : 'traces'} stored locally inside{' '}
                  <span className="font-mono-horology">media/</span>
                </span>
              </div>
            </div>

            {galleryItems.length === 0 ? (
              <div
                className="rounded-2xl border py-16 px-6 text-center space-y-2"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                <Camera size={24} className="mx-auto text-[var(--ink-tertiary)]" strokeWidth={1.5} />
                <h2 className="font-serif-editorial text-[22px] text-[var(--ink-primary)]">
                  Your visual filmstrip is waiting
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] max-w-[380px] mx-auto leading-relaxed">
                  Click any trace on Today and press <span className="font-mono-horology">Ctrl+V</span> to paste a screenshot or attach a photo. Every visual memory will collect here chronologically.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {galleryItems.map((item) => {
                  const cat = catMap.get(item.categoryId)
                  const src = `daymark-media://vault/${item.attachment.relPath}`
                  return (
                    <article
                      key={`${item.date}-${item.attachment.id}`}
                      className="rounded-2xl border overflow-hidden group flex flex-col"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                        boxShadow: 'var(--shadow-subtle)'
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxItem(item)}
                        className="aspect-[16/10] w-full overflow-hidden bg-[var(--bg-subtle)] cursor-zoom-in"
                      >
                        <img
                          src={src}
                          alt={item.traceTitle}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => void selectDate(item.date, true)}
                        className="p-3.5 text-left space-y-1 hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono-horology text-[10.5px] text-[var(--ink-tertiary)]">
                          <span>{item.date}</span>
                          <span>
                            {formatMin(item.startMin)}–{formatMin(item.endMin)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: cat?.color || '#4F6D8A' }}
                          />
                          <span className="text-[13px] font-medium text-[var(--ink-primary)] truncate">
                            {item.traceTitle}
                          </span>
                        </div>
                        {item.headline && (
                          <p className="font-italic-editorial text-[14px] text-[var(--ink-secondary)] truncate">
                            {item.headline}
                          </p>
                        )}
                      </button>
                    </article>
                  )
                })}
              </div>
            )}

            {lightboxItem && (
              <div
                onClick={() => setLightboxItem(null)}
                className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex flex-col items-center justify-center p-8 gap-3 cursor-zoom-out"
              >
                <img
                  src={`daymark-media://vault/${lightboxItem.attachment.relPath}`}
                  alt={lightboxItem.traceTitle}
                  className="max-w-full max-h-[82vh] rounded-xl shadow-2xl object-contain"
                />
                <div className="text-center text-xs text-white/85">
                  <span className="font-mono-horology">{lightboxItem.date}</span> · {lightboxItem.traceTitle}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'search' && (
          <div className="max-w-[780px] space-y-5">
            <div
              className="flex items-center gap-2.5 px-4 py-3 rounded-2xl border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                boxShadow: 'var(--shadow-subtle)'
              }}
            >
              <Search size={15} className="text-[var(--ink-tertiary)] shrink-0" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search across every day, headline, trace, or field note..."
                className="flex-1 bg-transparent text-sm outline-none selectable"
                autoFocus
              />
              {searching && (
                <span className="font-mono-horology text-[11px] text-[var(--ink-tertiary)]">
                  Searching…
                </span>
              )}
            </div>

            {query.trim() ? (
              <div className="space-y-2">
                {searchHits.length === 0 && !searching ? (
                  <p className="text-sm text-[var(--ink-secondary)] py-8 text-center">
                    No matching traces found in your local vault.
                  </p>
                ) : (
                  searchHits.map((hit, idx) => {
                    const cat = hit.categoryId ? catMap.get(hit.categoryId) : null
                    return (
                      <button
                        key={`${hit.date}-${hit.traceId || 'day'}-${idx}`}
                        type="button"
                        onClick={() => void selectDate(hit.date, true)}
                        className="w-full text-left p-4 rounded-xl border transition-all hover:border-[var(--border-strong)] cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)'
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-horology text-xs font-medium text-[var(--ink-primary)]">
                            {formatEditorialDate(hit.date)}
                          </span>
                          {hit.startMin !== undefined && hit.endMin !== undefined && (
                            <span className="font-mono-horology text-[11px] text-[var(--ink-tertiary)]">
                              {formatMin(hit.startMin)} – {formatMin(hit.endMin)}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          {cat && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px]"
                              style={{
                                backgroundColor: hexToRgba(cat.color, 0.16),
                                color: 'var(--ink-primary)'
                              }}
                            >
                              <CategoryIcon name={cat.icon} size={10} style={{ color: cat.color }} />
                              {cat.name}
                            </span>
                          )}
                          <span className="text-[13.5px] font-medium text-[var(--ink-primary)]">
                            {hit.traceTitle || hit.headline || 'Daily Entry'}
                          </span>
                        </div>
                        {hit.snippet && (
                          <p className="mt-1 text-xs text-[var(--ink-secondary)] line-clamp-2">
                            {hit.snippet}
                          </p>
                        )}
                      </button>
                    )
                  })
                )}
              </div>
            ) : (
              <div className="space-y-6">
                {echoDays.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.08em] text-[var(--ink-tertiary)]">
                      <History size={13} style={{ color: 'var(--accent-meridian)' }} />
                      <span>On This Day & Echoes</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {echoDays.map(({ label, record }) => {
                        const mins = record.traces.reduce((a, t) => a + Math.max(0, t.endMin - t.startMin), 0)
                        return (
                          <button
                            key={record.date}
                            type="button"
                            onClick={() => void selectDate(record.date, true)}
                            className="p-4 rounded-2xl border text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer space-y-1.5"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-hairline)',
                              boxShadow: 'var(--shadow-subtle)'
                            }}
                          >
                            <div className="flex items-center justify-between font-mono-horology text-[10.5px]">
                              <span style={{ color: 'var(--accent-meridian)' }}>{label}</span>
                              <span className="text-[var(--ink-tertiary)]">{record.date}</span>
                            </div>
                            <div className="font-italic-editorial text-[17px] text-[var(--ink-primary)] line-clamp-1">
                              {record.headline || `${record.traces.length} traces recorded`}
                            </div>
                            <div className="text-[11px] text-[var(--ink-secondary)]">
                              {formatDuration(mins)} logged · {record.traces.slice(0, 2).map((t) => t.title).join(', ')}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.08em] text-[var(--ink-tertiary)]">
                    <Sparkles size={13} style={{ color: 'var(--accent-meridian)' }} />
                    <span>Recent Marked Days ({year})</span>
                  </div>
                {recentNotableDays.length === 0 ? (
                  <p className="text-sm text-[var(--ink-secondary)] py-6">
                    Your recent days and headlines will appear here as you mark them.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {recentNotableDays.map((d) => {
                      const mins = d.traces.reduce((a, t) => a + Math.max(0, t.endMin - t.startMin), 0)
                      return (
                        <button
                          key={d.date}
                          type="button"
                          onClick={() => void selectDate(d.date, true)}
                          className="w-full text-left px-4 py-3 rounded-xl border flex items-center justify-between gap-4 hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-hairline)'
                          }}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs text-[var(--ink-tertiary)]">
                              <Calendar size={12} />
                              <span className="font-mono-horology">{d.date}</span>
                            </div>
                            <div className="font-serif-editorial italic text-[18px] text-[var(--ink-primary)] truncate mt-0.5">
                              {d.headline || `${d.traces.length} traces recorded`}
                            </div>
                          </div>
                          <span className="font-mono-horology text-xs text-[var(--ink-secondary)] shrink-0">
                            {formatDuration(mins)}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
