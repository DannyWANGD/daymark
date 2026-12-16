import {
  ArrowUpRight,
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  History,
  Search,
  Sparkles
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  addDays,
  formatDuration,
  formatEditorialDate,
  formatMin,
  formatShortDate,
  formatWeekdayShort,
  getWeekDates,
  hexToRgba,
  pad2,
  toDateKey
} from '@shared/time'
import type { Category, DayRecord, MediaGalleryItem, SearchHit, TraceEntry } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { CategoryIcon } from './CategoryIcon'

type ChronicleTab = 'week' | 'month' | 'year' | 'gallery' | 'search'

interface MonthHoverInfo {
  date: string
  minute: number
  headline: string
  trace: TraceEntry | null
  category: Category | null
}

interface YearDayHover {
  date: string
  headline: string
  totalMin: number
  topTrace: string | null
  dominantCat: Category | null
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
]
const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const WEEKDAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

function shiftYearMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 15)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`
}

function getMonthDateKeys(ym: string): string[] {
  const [y, m] = ym.split('-').map(Number)
  const daysInMonth = new Date(y, m, 0).getDate()
  return Array.from({ length: daysInMonth }, (_, i) => `${y}-${pad2(m)}-${pad2(i + 1)}`)
}

function getMonthGridCells(year: number, monthIdx: number): Array<string | null> {
  const firstDow = new Date(year, monthIdx, 1).getDay() // 0=Sun..6=Sat
  const leadingBlanks = firstDow === 0 ? 6 : firstDow - 1 // Monday-first
  const totalDays = new Date(year, monthIdx + 1, 0).getDate()
  const cells: Array<string | null> = []
  for (let i = 0; i < leadingBlanks; i++) cells.push(null)
  for (let d = 1; d <= totalDays; d++) {
    cells.push(`${year}-${pad2(monthIdx + 1)}-${pad2(d)}`)
  }
  return cells
}

export function ChronicleView() {
  const { selectedDate, selectDate, categories, settings, revision } = useDaymarkStore()
  const [tab, setTab] = useState<ChronicleTab>('month')
  const [monthKey, setMonthKey] = useState(() => selectedDate.slice(0, 7))
  const [year, setYear] = useState(() => Number(selectedDate.slice(0, 4)) || new Date().getFullYear())
  const [weekAnchor, setWeekAnchor] = useState(selectedDate)

  const [monthDays, setMonthDays] = useState<DayRecord[]>([])
  const [yearDays, setYearDays] = useState<DayRecord[]>([])
  const [weekDays, setWeekDays] = useState<DayRecord[]>([])
  const [spotlightCatId, setSpotlightCatId] = useState<string | null>(null)
  const [monthHover, setMonthHover] = useState<MonthHoverInfo | null>(null)
  const [yearHover, setYearHover] = useState<YearDayHover | null>(null)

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

  // Load month days (for 30x24h matrix)
  const monthDateKeys = useMemo(() => getMonthDateKeys(monthKey), [monthKey])
  useEffect(() => {
    let active = true
    void window.daymark
      .loadDaysRange(monthDateKeys[0], monthDateKeys[monthDateKeys.length - 1])
      .then((days) => {
        if (active) setMonthDays(days)
      })
    return () => {
      active = false
    }
  }, [monthKey, revision])

  // Load year days (for 12-Month Atlas & Recent Headlines)
  useEffect(() => {
    let active = true
    void window.daymark.loadYearDays(year).then((days) => {
      if (active) setYearDays(days)
    })
    return () => {
      active = false
    }
  }, [year, revision])

  // Load week days (for 7x24h Tapestry)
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

  // Load Media Gallery items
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

  // Load real "On This Day / Echoes"
  useEffect(() => {
    if (tab !== 'search') return
    let active = true
    const targets = [
      { label: 'One Week Ago', date: addDays(todayKey, -7) },
      { label: 'One Month Ago', date: addDays(todayKey, -30) },
      { label: 'One Year Ago', date: `${Number(todayKey.slice(0, 4)) - 1}${todayKey.slice(4)}` }
    ]
    void Promise.all(
      targets.map(async (t) => ({ label: t.label, record: await window.daymark.loadDay(t.date) }))
    ).then((results) => {
      if (active) {
        setEchoDays(results.filter((r) => r.record.traces.length > 0 || r.record.headline.trim()))
      }
    })
    return () => {
      active = false
    }
  }, [tab, todayKey, revision])

  // Debounced search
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

  // Responsive canvas observer for 30x24h Month Matrix
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0].contentRect.width)
      if (w > 220) setCanvasWidth(w)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [tab])

  const monthDayMap = useMemo(() => new Map(monthDays.map((d) => [d.date, d])), [monthDays])
  const yearDayMap = useMemo(() => new Map(yearDays.map((d) => [d.date, d])), [yearDays])
  const weekDayMap = useMemo(() => new Map(weekDays.map((d) => [d.date, d])), [weekDays])

  // ── 30x24h Monthly Editorial Rhythm Matrix Geometry ────────────────────────
  const LEFT_AXIS = 48
  const TOP_AXIS = 38
  const RIGHT_PAD = 12
  const BOTTOM_PAD = 14
  const MATRIX_H = 432 // 18px per hour — spacious, readable, crisp!
  const CANVAS_H = TOP_AXIS + MATRIX_H + BOTTOM_PAD

  useEffect(() => {
    if (tab !== 'month') return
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
    const emptyCol = isDark ? '#2D2B27' : '#F2EFE8'
    const weekendCol = isDark ? '#32302B' : '#EAE6DC'
    const hairline = isDark ? 'rgba(236,228,214,0.10)' : '#E3DFD5'
    const textMuted = isDark ? '#989286' : '#8C877C'
    const textStrong = isDark ? '#E8E4DB' : '#1B1A18'
    const accent = isDark ? '#DF8B62' : '#B85D3B'

    ctx.fillStyle = bgSurface
    ctx.fillRect(0, 0, canvasWidth, CANVAS_H)

    const plotW = Math.max(200, canvasWidth - LEFT_AXIS - RIGHT_PAD)
    const nDays = monthDateKeys.length
    const slotW = plotW / nDays
    const gap = Math.min(4, Math.max(2, slotW * 0.14))
    const colW = Math.max(6, slotW - gap)

    // Hour labels and subtle horizontal grid lines every 3 hours
    ctx.font = '10px "IBM Plex Mono", monospace'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    for (const h of [0, 3, 6, 9, 12, 15, 18, 21, 24]) {
      const y = TOP_AXIS + (h / 24) * MATRIX_H
      ctx.fillStyle = textMuted
      ctx.fillText(`${pad2(h)}:00`, LEFT_AXIS - 10, y)
      ctx.strokeStyle = hairline
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(LEFT_AXIS, Math.round(y) + 0.5)
      ctx.lineTo(LEFT_AXIS + plotW, Math.round(y) + 0.5)
      ctx.stroke()
    }

    // Paint generous 24–28px day ribbons across the month
    for (let i = 0; i < nDays; i++) {
      const dateKey = monthDateKeys[i]
      const x = LEFT_AXIS + i * slotW + gap / 2
      const dow = new Date(`${dateKey}T12:00:00`).getDay()
      const isWeekend = dow === 0 || dow === 6
      const isToday = dateKey === todayKey
      const dayNum = dateKey.slice(8)
      const dowLetter = WEEKDAY_LETTERS[dow === 0 ? 6 : dow - 1]

      // Column header: weekday letter + date number
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      ctx.font = '9px "IBM Plex Mono", monospace'
      ctx.fillStyle = isToday ? accent : textMuted
      ctx.fillText(dowLetter, x + colW / 2, TOP_AXIS - 19)

      ctx.font = isToday ? '600 10.5px "IBM Plex Mono", monospace' : '10px "IBM Plex Mono", monospace'
      ctx.fillStyle = isToday ? accent : textStrong
      ctx.fillText(dayNum, x + colW / 2, TOP_AXIS - 6)

      // Base column card
      ctx.fillStyle = isWeekend ? weekendCol : emptyCol
      ctx.beginPath()
      ctx.roundRect(x, TOP_AXIS, colW, MATRIX_H, 4)
      ctx.fill()

      const record = monthDayMap.get(dateKey)
      if (!record || record.traces.length === 0) continue

      for (const trace of record.traces) {
        const cat = catMap.get(trace.categoryId)
        const baseColor = cat?.color || '#4F6D8A'
        const y1 = TOP_AXIS + (trace.startMin / 1440) * MATRIX_H
        const y2 = TOP_AXIS + (Math.max(trace.startMin + 12, trace.endMin) / 1440) * MATRIX_H
        const h = Math.max(2.5, y2 - y1 - 0.8)

        if (spotlightCatId && trace.categoryId !== spotlightCatId) {
          ctx.fillStyle = hexToRgba(baseColor, isDark ? 0.14 : 0.12)
        } else {
          ctx.fillStyle = baseColor
        }
        ctx.beginPath()
        ctx.roundRect(x, y1, colW, h, 2.5)
        ctx.fill()
      }

      // Highlight outline on Today's column
      if (isToday) {
        ctx.strokeStyle = accent
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.roundRect(x - 0.5, TOP_AXIS - 0.5, colW + 1, MATRIX_H + 1, 4.5)
        ctx.stroke()
      }
    }

    // Active hover indicator
    if (monthHover) {
      const idx = monthDateKeys.indexOf(monthHover.date)
      if (idx >= 0) {
        const hx = LEFT_AXIS + idx * slotW + gap / 2
        const hy = TOP_AXIS + (monthHover.minute / 1440) * MATRIX_H
        ctx.strokeStyle = accent
        ctx.lineWidth = 1.2
        ctx.strokeRect(hx - 1, TOP_AXIS - 1, colW + 2, MATRIX_H + 2)

        ctx.beginPath()
        ctx.moveTo(LEFT_AXIS, hy)
        ctx.lineTo(LEFT_AXIS + plotW, hy)
        ctx.strokeStyle = hexToRgba(accent, 0.55)
        ctx.lineWidth = 1
        ctx.stroke()
      }
    }
  }, [tab, canvasWidth, monthDateKeys, monthDayMap, catMap, spotlightCatId, settings.theme, monthHover, todayKey])

  const handleMonthCanvasMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return
    const mx = e.clientX - rect.left
    const my = e.clientY - rect.top
    const plotW = Math.max(200, canvasWidth - LEFT_AXIS - RIGHT_PAD)
    if (mx < LEFT_AXIS || mx > LEFT_AXIS + plotW || my < TOP_AXIS || my > TOP_AXIS + MATRIX_H) {
      setMonthHover(null)
      return
    }
    const dayIdx = Math.min(
      monthDateKeys.length - 1,
      Math.max(0, Math.floor(((mx - LEFT_AXIS) / plotW) * monthDateKeys.length))
    )
    const minute = Math.min(1439, Math.max(0, Math.round(((my - TOP_AXIS) / MATRIX_H) * 1440)))
    const date = monthDateKeys[dayIdx]
    const record = monthDayMap.get(date)
    const trace =
      record?.traces.find((t) => minute >= t.startMin && minute <= Math.max(t.startMin + 12, t.endMin)) || null

    setMonthHover({
      date,
      minute,
      headline: record?.headline || '',
      trace,
      category: trace ? catMap.get(trace.categoryId) || null : null
    })
  }

  // Month stats
  const monthStats = useMemo(() => {
    let mins = 0
    let activeDays = 0
    for (const d of monthDays) {
      let dm = 0
      for (const t of d.traces) {
        if (spotlightCatId && t.categoryId !== spotlightCatId) continue
        dm += Math.max(0, t.endMin - t.startMin)
      }
      if (dm > 0) {
        mins += dm
        activeDays++
      }
    }
    return { mins, activeDays }
  }, [monthDays, spotlightCatId])

  // Year 12-Month Atlas metrics
  const yearMonthlyTotals = useMemo(() => {
    return Array.from({ length: 12 }, (_, mIdx) => {
      const prefix = `${year}-${pad2(mIdx + 1)}`
      let totalMin = 0
      const byCat: Record<string, number> = {}
      for (const d of yearDays) {
        if (!d.date.startsWith(prefix)) continue
        for (const t of d.traces) {
          if (spotlightCatId && t.categoryId !== spotlightCatId) continue
          const dur = Math.max(0, t.endMin - t.startMin)
          totalMin += dur
          byCat[t.categoryId] = (byCat[t.categoryId] || 0) + dur
        }
      }
      return { monthIdx: mIdx, prefix, totalMin, byCat }
    })
  }, [yearDays, year, spotlightCatId])

  const yearTotalMin = useMemo(
    () => yearMonthlyTotals.reduce((a, m) => a + m.totalMin, 0),
    [yearMonthlyTotals]
  )
  const maxYearMonthMin = Math.max(600, ...yearMonthlyTotals.map((m) => m.totalMin))

  const monthHeading = useMemo(() => {
    const [y, m] = monthKey.split('-').map(Number)
    return `${MONTH_NAMES[(m || 1) - 1]} ${y}`
  }, [monthKey])

  const recentNotableDays = useMemo(
    () =>
      [...yearDays]
        .filter((d) => d.headline.trim() || d.traces.length > 0)
        .reverse()
        .slice(0, 20),
    [yearDays]
  )

  // Shared Pillar Spotlight Filter Strip (used by Month & Year views)
  const renderPillarSpotlight = () => (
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
        All Categories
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
  )

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Header */}
      <div
        className="shrink-0 px-6 pt-5 pb-4 border-b flex flex-wrap items-center justify-between gap-4"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <h1 className="font-serif-editorial text-[26px] leading-tight text-[var(--ink-primary)]">
            Chronicle
          </h1>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            Zoom effortlessly across your Week (7×24h), Month (30×24h), Year (12-Month Atlas), and visual memories.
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
              { id: 'week', label: 'Week' },
              { id: 'month', label: 'Month · 30×24h' },
              { id: 'year', label: 'Year Atlas' },
              { id: 'gallery', label: 'Gallery' },
              { id: 'search', label: 'Search' }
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
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 pb-10">
        {/* ─── TIER 1: WEEK (7 × 24h TAPESTRY) ────────────────────────────── */}
        {tab === 'week' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-3">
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
                        <div className="font-italic-editorial text-[11.5px] text-[var(--ink-secondary)] truncate mt-0.5">
                          {rec.headline}
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>

              <div
                className="grid relative"
                style={{ gridTemplateColumns: '52px repeat(7, minmax(0, 1fr))', height: 576 }}
              >
                <div className="relative select-none">
                  {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => (
                    <span
                      key={h}
                      className="absolute right-2 -translate-y-1/2 font-mono-horology text-[10px] text-[var(--ink-tertiary)]"
                      style={{ top: `${(h / 24) * 100}%` }}
                    >
                      {`${pad2(h)}:00`}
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
                              backgroundColor: hexToRgba(color, settings.theme === 'obsidian' ? 0.3 : 0.16),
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

        {/* ─── TIER 2: MONTH (30 × 24h WIDE EDITORIAL RHYTHM MATRIX) ──────── */}
        {tab === 'month' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMonthKey((m) => shiftYearMonth(m, -1))}
                  className="w-7 h-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="font-serif-editorial text-[26px] px-1 text-[var(--ink-primary)]">
                  {monthHeading}
                </span>
                <button
                  type="button"
                  onClick={() => setMonthKey((m) => shiftYearMonth(m, 1))}
                  className="w-7 h-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <ChevronRight size={14} />
                </button>
                <span className="ml-2 font-mono-horology text-xs text-[var(--ink-secondary)]">
                  {formatDuration(monthStats.mins)} across {monthStats.activeDays}{' '}
                  {monthStats.activeDays === 1 ? 'day' : 'days'}
                </span>
              </div>

              {renderPillarSpotlight()}
            </div>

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
                onMouseMove={handleMonthCanvasMove}
                onMouseLeave={() => setMonthHover(null)}
                onClick={() => {
                  if (monthHover) void selectDate(monthHover.date, true)
                }}
                style={{ width: '100%', height: CANVAS_H, display: 'block', cursor: 'pointer' }}
              />

              {/* Crisp Hover Inspection Strip */}
              <div
                className="mt-3 pt-3 border-t flex items-center justify-between gap-4 min-h-[40px]"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                {monthHover ? (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-horology text-xs font-medium text-[var(--ink-primary)] shrink-0">
                        {formatShortDate(monthHover.date)} ({formatWeekdayShort(monthHover.date)}) ·{' '}
                        {formatMin(monthHover.minute)}
                      </span>
                      {monthHover.trace ? (
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: monthHover.category?.color || '#4F6D8A' }}
                          />
                          <span className="text-xs font-medium text-[var(--ink-primary)] truncate">
                            {monthHover.trace.title}
                          </span>
                          <span className="font-mono-horology text-[11px] text-[var(--ink-secondary)] shrink-0">
                            ({formatMin(monthHover.trace.startMin)}–{formatMin(monthHover.trace.endMin)})
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--ink-tertiary)]">Unrecorded / quiet hour</span>
                      )}
                    </div>
                    <span className="font-italic-editorial text-[15px] text-[var(--ink-secondary)] truncate max-w-[340px]">
                      {monthHover.headline || 'Click column to open this day'}
                    </span>
                  </>
                ) : (
                  <p className="text-xs text-[var(--ink-tertiary)]">
                    Each vertical ribbon is one full 24-hour day of {monthHeading}. Hover any hour to inspect · Click any day to edit.
                  </p>
                )}
              </div>
            </div>
          </>
        )}

        {/* ─── TIER 3: YEAR (12-MONTH EDITORIAL ATLAS — 4×3 CALENDAR GRIDS) ─ */}
        {tab === 'year' && (
          <div className="space-y-5">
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
                <span className="font-serif-editorial text-[28px] px-1 text-[var(--ink-primary)]">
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
                <span className="ml-2 font-mono-horology text-xs text-[var(--ink-secondary)]">
                  {formatDuration(yearTotalMin)} across {yearDays.filter((d) => d.traces.length > 0).length} days
                </span>
              </div>

              {renderPillarSpotlight()}
            </div>

            {/* Live Hover Preview Strip for Year Atlas */}
            <div
              className="px-4 py-2.5 rounded-xl border flex items-center justify-between gap-4 min-h-[42px]"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              {yearHover ? (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-horology text-xs font-medium text-[var(--ink-primary)] shrink-0">
                      {formatEditorialDate(yearHover.date)}
                    </span>
                    <span className="font-mono-horology text-xs text-[var(--ink-secondary)] shrink-0">
                      {yearHover.totalMin > 0 ? formatDuration(yearHover.totalMin) : 'No traces'}
                    </span>
                    {yearHover.dominantCat && (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px]"
                        style={{
                          backgroundColor: hexToRgba(yearHover.dominantCat.color, 0.16),
                          color: 'var(--ink-primary)'
                        }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: yearHover.dominantCat.color }}
                        />
                        {yearHover.dominantCat.name}
                      </span>
                    )}
                  </div>
                  <span className="font-italic-editorial text-[15px] text-[var(--ink-secondary)] truncate max-w-[360px]">
                    {yearHover.headline || yearHover.topTrace || 'Click tile to open day'}
                  </span>
                </>
              ) : (
                <p className="text-xs text-[var(--ink-tertiary)]">
                  Hover any day tile to inspect · Click a day to open it on Today · Click a month name to zoom into its 30×24h matrix.
                </p>
              )}
            </div>

            {/* 4 × 3 Twelve-Month Editorial Calendar Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {yearMonthlyTotals.map(({ monthIdx, prefix, totalMin }) => {
                const cells = getMonthGridCells(year, monthIdx)
                return (
                  <div
                    key={prefix}
                    className="p-4 rounded-2xl border space-y-3"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      boxShadow: 'var(--shadow-subtle)'
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMonthKey(prefix)
                        setTab('month')
                      }}
                      className="w-full flex items-baseline justify-between group cursor-pointer"
                      title={`Zoom into ${MONTH_NAMES[monthIdx]} 30×24h Matrix`}
                    >
                      <span className="font-serif-editorial text-[19px] text-[var(--ink-primary)] group-hover:text-[var(--accent-meridian)] transition-colors flex items-center gap-1">
                        <span>{MONTH_NAMES[monthIdx]}</span>
                        <ArrowUpRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                      </span>
                      <span className="font-mono-horology text-[11px] text-[var(--ink-tertiary)]">
                        {totalMin > 0 ? formatDuration(totalMin) : '—'}
                      </span>
                    </button>

                    {/* Mon–Sun header */}
                    <div className="grid grid-cols-7 gap-1 text-center font-mono-horology text-[9px] text-[var(--ink-tertiary)]">
                      {WEEKDAY_LETTERS.map((l, idx) => (
                        <span key={idx}>{l}</span>
                      ))}
                    </div>

                    {/* Tactile Square Day Tiles */}
                    <div className="grid grid-cols-7 gap-1">
                      {cells.map((dk, idx) => {
                        if (!dk) return <div key={`blank-${idx}`} className="aspect-square" />
                        const rec = yearDayMap.get(dk)
                        const isToday = dk === todayKey

                        // Compute total & dominant category (ignoring sleep if other categories exist unless spotlighting)
                        let dayMin = 0
                        const catTotals = new Map<string, number>()
                        for (const t of rec?.traces || []) {
                          if (spotlightCatId && t.categoryId !== spotlightCatId) continue
                          const dur = Math.max(0, t.endMin - t.startMin)
                          dayMin += dur
                          catTotals.set(t.categoryId, (catTotals.get(t.categoryId) || 0) + dur)
                        }

                        let dominantCat: Category | null = null
                        let bestMins = 0
                        catTotals.forEach((m, cid) => {
                          if (m > bestMins) {
                            bestMins = m
                            dominantCat = catMap.get(cid) || null
                          }
                        })

                        const intensity =
                          dayMin === 0
                            ? 0
                            : spotlightCatId
                              ? Math.min(0.95, 0.25 + (dayMin / 360) * 0.7)
                              : Math.min(0.92, 0.24 + (dayMin / 780) * 0.68)

                        const fill =
                          dayMin > 0 && dominantCat
                            ? hexToRgba((dominantCat as Category).color, intensity)
                            : 'var(--mosaic-empty)'

                        return (
                          <button
                            key={dk}
                            type="button"
                            onMouseEnter={() =>
                              setYearHover({
                                date: dk,
                                headline: rec?.headline || '',
                                totalMin: dayMin,
                                topTrace: rec?.traces[0]?.title || null,
                                dominantCat
                              })
                            }
                            onMouseLeave={() => setYearHover(null)}
                            onClick={() => void selectDate(dk, true)}
                            className="aspect-square rounded-[5px] transition-transform hover:scale-115 cursor-pointer flex items-center justify-center font-mono-horology text-[8.5px]"
                            style={{
                              backgroundColor: fill,
                              outline: isToday ? '1.5px solid var(--accent-meridian)' : 'none',
                              outlineOffset: '1px',
                              color: dayMin > 0 ? 'rgba(255,255,255,0.82)' : 'var(--ink-tertiary)'
                            }}
                          >
                            {Number(dk.slice(8))}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* 12-Month Proportion Bar Comparison */}
            <div
              className="p-5 rounded-2xl border space-y-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                boxShadow: 'var(--shadow-subtle)'
              }}
            >
              <div className="flex items-center justify-between">
                <h2 className="font-serif-editorial text-[20px] text-[var(--ink-primary)]">
                  {year} Monthly Volume by Category
                </h2>
                <span className="font-mono-horology text-[11px] text-[var(--ink-tertiary)]">
                  Click any month bar to open its 30×24h matrix
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2.5 items-end h-[128px] pt-3">
                {yearMonthlyTotals.map((m) => (
                  <button
                    key={m.prefix}
                    type="button"
                    onClick={() => {
                      setMonthKey(m.prefix)
                      setTab('month')
                    }}
                    className="flex flex-col items-center justify-end h-full gap-1.5 group cursor-pointer"
                    title={`${MONTH_NAMES[m.monthIdx]}: ${formatDuration(m.totalMin)}`}
                  >
                    <div
                      className="w-full max-w-[32px] flex flex-col-reverse rounded-md overflow-hidden transition-opacity group-hover:opacity-85"
                      style={{
                        height: `${m.totalMin > 0 ? Math.max(8, (m.totalMin / maxYearMonthMin) * 96) : 4}px`,
                        backgroundColor: m.totalMin > 0 ? 'transparent' : 'var(--bg-muted)'
                      }}
                    >
                      {categories.map((cat) => {
                        const cm = m.byCat[cat.id] || 0
                        if (cm <= 0) return null
                        return (
                          <div
                            key={cat.id}
                            style={{
                              height: `${(cm / Math.max(1, m.totalMin)) * 100}%`,
                              backgroundColor: cat.color
                            }}
                          />
                        )
                      })}
                    </div>
                    <span className="font-mono-horology text-[9.5px] text-[var(--ink-tertiary)] group-hover:text-[var(--ink-primary)]">
                      {MONTH_SHORT[m.monthIdx]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ─── MEMORY GALLERY ─────────────────────────────────────────────── */}
        {tab === 'gallery' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <Camera size={14} style={{ color: 'var(--accent-meridian)' }} />
              <span>
                {galleryItems.length} visual {galleryItems.length === 1 ? 'trace' : 'traces'} stored locally inside{' '}
                <span className="font-mono-horology">media/</span>
              </span>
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

        {/* ─── SEARCH & ON THIS DAY ECHOES ────────────────────────────────── */}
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
                              {formatDuration(mins)} logged ·{' '}
                              {record.traces
                                .slice(0, 2)
                                .map((t) => t.title)
                                .join(', ')}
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
                              <div className="font-italic-editorial text-[17px] text-[var(--ink-primary)] truncate mt-0.5">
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
