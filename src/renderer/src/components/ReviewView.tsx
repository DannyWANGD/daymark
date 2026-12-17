import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Edit3,
  ExternalLink,
  Feather,
  Flame,
  MessageSquareText,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Sun,
  Wind
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { computeReviewAnalytics, type EnergyCurvePoint } from '@shared/analytics'
import {
  addDays,
  formatDuration,
  formatEditorialDate,
  formatShortDate,
  formatWeekdayShort,
  getWeekDates,
  hexToRgba,
  toDateKey
} from '@shared/time'
import type {
  Category,
  CuratedSpark,
  DailyReviewResult,
  DayRecord,
  MonthlyReviewResult,
  WeeklyReviewResult
} from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { CategoryIcon } from './CategoryIcon'
import { EditorialMarkdown } from './EditorialMarkdown'

type ReviewRange = 'day' | 'week' | 'month' | 'year'
type StudioTab = 'daily' | 'weekly' | 'monthly' | 'ask'

interface QATurn {
  id: number
  question: string
  answer: string
}

const SPARK_META: Record<CuratedSpark['kind'], { label: string; color: string }> = {
  curiosity: { label: 'CURIOSITY · RABBIT HOLE', color: '#588182' },
  story: { label: 'TRUE STORY', color: '#B85D3B' },
  essay: { label: 'ESSAY', color: '#4F6D8A' },
  book: { label: 'BOOK', color: '#7C6482' },
  quote: { label: 'PASSAGE', color: '#A8884E' },
  idea: { label: 'LENS', color: '#5C7C66' }
}

const JOURNAL_TEMPLATES: { label: string; subtitle: string; body: string }[] = [
  {
    label: 'Energy & Micro-Wins (Low-Pressure)',
    subtitle: 'Gentle check-in for low-energy or rebuilding days',
    body: `## Quiet Energy Check\n\n- **One small thing that steadied me today:** \n- **What drained me (without self-blame):** \n- **One tiny act of care I kept:** \n\n> Tomorrow only needs one gentle beginning.`
  },
  {
    label: 'Stoic Evening Clearing',
    subtitle: 'Release what is outside your control before sleep',
    body: `## Evening Clearing\n\n- **What was within my control that I handled well:** \n- **What was outside my control that I can set down tonight:** \n- **One honest lesson to carry into tomorrow:** \n`
  },
  {
    label: 'Rose · Bud · Thorn',
    subtitle: 'Bright spot, curiosity, and gentle friction',
    body: `## Rose, Bud & Thorn\n\n- **Rose (a bright or calm moment):** \n- **Bud (something I am curious about tomorrow):** \n- **Thorn (a point of friction to soften):** \n`
  }
]

const ASK_STARTERS = [
  'Share a short true story or essay that resonates with my week',
  'What moments quietly gave me the most life lately?',
  'What one obligation or worry can I kindly drop next week?',
  'Spot the hidden thread connecting my best mornings'
]

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[Math.min(points.length - 1, i + 2)]
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = p1.y + (p2.y - p0.y) / 6
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
  }
  return d
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 15)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function formatMonthHeading(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m - 1, 15).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

function SparkCard({ spark }: { spark: CuratedSpark }) {
  const meta = SPARK_META[spark.kind] || SPARK_META.idea
  return (
    <div
      className="p-4 rounded-2xl border flex flex-col justify-between gap-3"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
        boxShadow: 'var(--shadow-subtle)'
      }}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span
            className="font-mono-horology text-[9.5px] uppercase tracking-[0.12em] px-2 py-0.5 rounded-full"
            style={{
              backgroundColor: hexToRgba(meta.color, 0.16),
              color: meta.color
            }}
          >
            {meta.label}
          </span>
          {spark.url && (
            <a
              href={spark.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono-horology text-[10px] text-[var(--ink-secondary)] hover:text-[var(--accent-meridian)] transition-colors"
              title={spark.url}
            >
              <span>Open</span>
              <ExternalLink size={10} />
            </a>
          )}
        </div>

        <div>
          <h4 className="font-serif-editorial text-[18px] leading-snug text-[var(--ink-primary)] selectable">
            {spark.title}
          </h4>
          {spark.authorOrSource && (
            <div className="text-[11px] text-[var(--ink-tertiary)] mt-0.5 selectable">
              {spark.authorOrSource}
            </div>
          )}
        </div>

        <p className="text-[12.5px] leading-[1.72] text-[var(--ink-secondary)] selectable">
          {spark.body}
        </p>
      </div>
    </div>
  )
}

function SparksGallery({ sparks, title }: { sparks: CuratedSpark[]; title?: string }) {
  if (!sparks || sparks.length === 0) return null
  return (
    <div className="space-y-3 pt-1">
      <div className="flex items-center gap-2 font-mono-horology text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-tertiary)]">
        <Compass size={12} style={{ color: 'var(--accent-meridian)' }} />
        <span>{title || 'Divergent Sparks · Curiosities, Stories & Wide Horizons'}</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {sparks.map((spark, idx) => (
          <SparkCard key={`${spark.title}-${idx}`} spark={spark} />
        ))}
      </div>
    </div>
  )
}

function DayMiniRibbon({ day, catMap }: { day: DayRecord; catMap: Map<string, Category> }) {
  return (
    <div
      className="h-2.5 w-full rounded-full overflow-hidden relative border"
      style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
      title="24-hour visual shape of this day (00:00 → 24:00)"
    >
      {day.traces.map((t) => {
        const cat = catMap.get(t.categoryId)
        const leftPct = (t.startMin / 1440) * 100
        const widthPct = Math.max(0.6, ((t.endMin - t.startMin) / 1440) * 100)
        return (
          <div
            key={t.id}
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: `${leftPct}%`,
              width: `${widthPct}%`,
              backgroundColor: cat?.color || '#4F6D8A'
            }}
          />
        )
      })}
    </div>
  )
}

export function ReviewView() {
  const {
    selectedDate,
    selectDate,
    categories,
    settings,
    dayRevision,
    reviewRevision,
    commitDayChange,
    setActiveView,
    showToast
  } = useDaymarkStore()

  const [range, setRange] = useState<ReviewRange>('week')
  const [days, setDays] = useState<DayRecord[]>([])
  const [trendDays, setTrendDays] = useState<DayRecord[]>([])
  const [hoveredBucket, setHoveredBucket] = useState<EnergyCurvePoint | null>(null)

  // Studio Tab: Clean 4-way separation (Daily | Weekly | Monthly | Ask Archive)
  const [studioTab, setStudioTab] = useState<StudioTab>('daily')
  const [weekAnchor, setWeekAnchor] = useState<string>(selectedDate)
  const [monthKey, setMonthKey] = useState<string>(selectedDate.slice(0, 7))

  // Saved + Live Weekly & Monthly Review states & dedicated local shelves
  const [weeklyReview, setWeeklyReview] = useState<WeeklyReviewResult | null>(null)
  const [savedWeeklyList, setSavedWeeklyList] = useState<WeeklyReviewResult[]>([])
  const [weeklyQuery, setWeeklyQuery] = useState('')
  const [weeklyLoading, setWeeklyLoading] = useState(false)

  const [monthlyReview, setMonthlyReview] = useState<MonthlyReviewResult | null>(null)
  const [savedMonthlyList, setSavedMonthlyList] = useState<MonthlyReviewResult[]>([])
  const [monthlyQuery, setMonthlyQuery] = useState('')
  const [monthlyLoading, setMonthlyLoading] = useState(false)

  const [aiError, setAiError] = useState<string | null>(null)

  // Ask Archive state
  const [askInput, setAskInput] = useState('')
  const [qaHistory, setQaHistory] = useState<QATurn[]>([])
  const [askLoading, setAskLoading] = useState(false)

  // Daily Review & Journal Archive state (Two-pane editorial book library)
  const [journalList, setJournalList] = useState<DayRecord[]>([])
  const [journalFilter, setJournalFilter] = useState<'all' | 'reflections' | 'month'>('all')
  const [journalQuery, setJournalQuery] = useState('')
  const [journalActiveDate, setJournalActiveDate] = useState<string>(selectedDate)
  const [journalActiveRecord, setJournalActiveRecord] = useState<DayRecord | null>(null)
  const [journalDraft, setJournalDraft] = useState('')
  const [journalMode, setJournalMode] = useState<'read' | 'edit'>('read')
  const [journalSaveState, setJournalSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false)

  // Dedicated AI Daily Review state (stored in reviews/daily-YYYY-MM-DD.json)
  const [dailyReview, setDailyReview] = useState<DailyReviewResult | null>(null)
  const [dailyLoading, setDailyLoading] = useState(false)

  const templateMenuRef = useRef<HTMLDivElement>(null)
  const journalTextareaRef = useRef<HTMLTextAreaElement>(null)
  const journalModeRef = useRef(journalMode)
  const journalDirtyRef = useRef(false)

  useEffect(() => {
    journalModeRef.current = journalMode
  }, [journalMode])

  // Close template menu on outside click or Escape
  useEffect(() => {
    if (!templateMenuOpen) return
    const onMouseDown = (e: MouseEvent) => {
      if (templateMenuRef.current && !templateMenuRef.current.contains(e.target as Node)) {
        setTemplateMenuOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTemplateMenuOpen(false)
    }
    window.addEventListener('mousedown', onMouseDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [templateMenuOpen])

  // Keep daily review synced when user navigates selectedDate externally
  useEffect(() => {
    setJournalActiveDate(selectedDate)
  }, [selectedDate])

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])

  // Week span for Weekly Review tab
  const weekDates = useMemo(() => getWeekDates(weekAnchor), [weekAnchor])
  const weekPeriodKey = `${weekDates[0]}_${weekDates[6]}`
  const weekPeriodLabel = `${formatShortDate(weekDates[0])} – ${formatShortDate(weekDates[6])}`
  const monthLabel = useMemo(() => formatMonthHeading(monthKey), [monthKey])

  // Load saved Weekly Review & full Weekly Archive list (only on review changes, not every day edit)
  useEffect(() => {
    let active = true
    setAiError(null)
    void Promise.all([
      window.daymark.loadSavedWeeklyReview(weekPeriodKey),
      window.daymark.listSavedWeeklyReviews()
    ]).then(([saved, list]) => {
      if (!active) return
      setWeeklyReview(saved)
      setSavedWeeklyList(list)
    })
    return () => {
      active = false
    }
  }, [weekPeriodKey, reviewRevision])

  // Load saved Monthly Review & full Monthly Archive list (only on review changes)
  useEffect(() => {
    let active = true
    setAiError(null)
    void Promise.all([
      window.daymark.loadSavedMonthlyReview(monthKey),
      window.daymark.listSavedMonthlyReviews()
    ]).then(([saved, list]) => {
      if (!active) return
      setMonthlyReview(saved)
      setSavedMonthlyList(list)
    })
    return () => {
      active = false
    }
  }, [monthKey, reviewRevision])

  // Load Daily Journal index
  useEffect(() => {
    let active = true
    void window.daymark.listJournalDays().then((list) => {
      if (active) setJournalList(list)
    })
    return () => {
      active = false
    }
  }, [dayRevision])

  // Effect 1: Load selected day + its saved AI daily review ONLY when date changes
  useEffect(() => {
    let active = true
    journalDirtyRef.current = false
    setJournalSaveState('idle')
    setAiError(null)
    void Promise.all([
      window.daymark.loadDay(journalActiveDate),
      window.daymark.loadSavedDailyReview(journalActiveDate)
    ]).then(([rec, savedDaily]) => {
      if (!active) return
      setJournalActiveRecord(rec)
      setJournalDraft(rec.reflection || '')
      setJournalMode(rec.reflection.trim() ? 'read' : 'edit')
      setDailyReview(savedDaily)
    })
    return () => {
      active = false
    }
  }, [journalActiveDate])

  // Sync saved AI daily review if refreshed externally
  useEffect(() => {
    let active = true
    void window.daymark.loadSavedDailyReview(journalActiveDate).then((savedDaily) => {
      if (active) setDailyReview(savedDaily)
    })
    return () => {
      active = false
    }
  }, [reviewRevision])

  // Effect 2: Quietly sync traces/headline on day revision without clobbering active edit draft
  useEffect(() => {
    let active = true
    void window.daymark.loadDay(journalActiveDate).then((rec) => {
      if (!active) return
      setJournalActiveRecord(rec)
      if (!journalDirtyRef.current && journalModeRef.current !== 'edit') {
        setJournalDraft(rec.reflection || '')
      }
    })
    return () => {
      active = false
    }
  }, [dayRevision])

  // Telemetry range span
  const rangeSpan = useMemo(() => {
    if (range === 'day') return { start: selectedDate, end: selectedDate, label: formatShortDate(selectedDate) }
    if (range === 'week') {
      const start = addDays(selectedDate, -6)
      return { start, end: selectedDate, label: `${formatShortDate(start)} – ${formatShortDate(selectedDate)}` }
    }
    if (range === 'month') {
      const start = addDays(selectedDate, -29)
      return { start, end: selectedDate, label: 'Last 30 Days' }
    }
    const year = selectedDate.slice(0, 4)
    return { start: `${year}-01-01`, end: `${year}-12-31`, label: `Year ${year}` }
  }, [range, selectedDate])

  useEffect(() => {
    let active = true
    void window.daymark.loadDaysRange(rangeSpan.start, rangeSpan.end).then((loaded) => {
      if (active) setDays(loaded)
    })
    return () => {
      active = false
    }
  }, [rangeSpan.start, rangeSpan.end, dayRevision])

  useEffect(() => {
    let active = true
    void window.daymark.loadDaysRange(addDays(selectedDate, -29), selectedDate).then((loaded) => {
      if (active) setTrendDays(loaded)
    })
    return () => {
      active = false
    }
  }, [selectedDate, dayRevision])

  const analytics = useMemo(
    () => computeReviewAnalytics(days, categories, toDateKey()),
    [days, categories]
  )
  const trendAnalytics = useMemo(
    () => computeReviewAnalytics(trendDays, categories, toDateKey()),
    [trendDays, categories]
  )

  const handleSaveJournalDraft = async (nextText: string) => {
    const baseRecord =
      journalActiveRecord ?? (await window.daymark.loadDay(journalActiveDate))
    const updated: DayRecord = { ...baseRecord, reflection: nextText }
    setJournalSaveState('saving')
    setJournalActiveRecord(updated)
    journalDirtyRef.current = false
    try {
      await commitDayChange(updated, false)
      setJournalSaveState('saved')
      setTimeout(() => {
        setJournalSaveState((prev) => (prev === 'saved' ? 'idle' : prev))
      }, 1800)
    } catch {
      setJournalSaveState('idle')
    }
  }

  const handleInsertTemplate = async (tpl: (typeof JOURNAL_TEMPLATES)[number]) => {
    const next = journalDraft.trim()
      ? `${journalDraft.trim()}\n\n${tpl.body}`
      : tpl.body
    journalDirtyRef.current = true
    setJournalDraft(next)
    setJournalMode('edit')
    setTemplateMenuOpen(false)
    await handleSaveJournalDraft(next)
    showToast(`Inserted "${tpl.label}"`)
    requestAnimationFrame(() => {
      const el = journalTextareaRef.current
      if (el) {
        el.focus()
        el.setSelectionRange(next.length, next.length)
      }
    })
  }

  const handleGenerateDaily = async () => {
    const targetDay =
      journalActiveRecord ?? (await window.daymark.loadDay(journalActiveDate))
    if (targetDay.traces.length === 0 && !targetDay.reflection.trim()) {
      setAiError(`No recorded traces or journal notes on ${targetDay.date} yet.`)
      return
    }
    setDailyLoading(true)
    setAiError(null)
    try {
      const res = await window.daymark.generateDailyReviewAI(targetDay)
      setDailyReview(res)
      showToast(`Saved daily review for ${targetDay.date}`)
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate daily review.')
    } finally {
      setDailyLoading(false)
    }
  }

  const handleApplyDailyHeadline = async (headline: string) => {
    const baseRecord =
      journalActiveRecord ?? (await window.daymark.loadDay(journalActiveDate))
    const updated: DayRecord = { ...baseRecord, headline }
    setJournalActiveRecord(updated)
    await commitDayChange(updated, false)
    showToast(`Applied headline to ${baseRecord.date}`)
  }

  const handleGenerateWeekly = async () => {
    setWeeklyLoading(true)
    setAiError(null)
    try {
      const weekDays = await window.daymark.loadDaysRange(weekDates[0], weekDates[6])
      if (weekDays.length === 0) {
        setAiError(`No recorded days found between ${weekPeriodLabel}.`)
        return
      }
      const res = await window.daymark.generateWeeklyReviewAI(weekDays, weekPeriodKey, weekPeriodLabel)
      setWeeklyReview(res)
      const list = await window.daymark.listSavedWeeklyReviews()
      setSavedWeeklyList(list)
      showToast(`Saved weekly review for ${weekPeriodLabel}`)
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate weekly review.')
    } finally {
      setWeeklyLoading(false)
    }
  }

  const handleGenerateMonthly = async () => {
    setMonthlyLoading(true)
    setAiError(null)
    try {
      const monthDays = await window.daymark.loadDaysRange(`${monthKey}-01`, `${monthKey}-31`)
      if (monthDays.length === 0) {
        setAiError(`No recorded days found in ${monthLabel}.`)
        return
      }
      const res = await window.daymark.generateMonthlyReviewAI(monthDays, monthKey, monthLabel)
      setMonthlyReview(res)
      const list = await window.daymark.listSavedMonthlyReviews()
      setSavedMonthlyList(list)
      showToast(`Saved monthly review for ${monthLabel}`)
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate monthly review.')
    } finally {
      setMonthlyLoading(false)
    }
  }

  const handleAskArchive = async (promptText?: string) => {
    const q = (promptText ?? askInput).trim()
    if (!q || askLoading) return
    setStudioTab('ask')
    setAskInput('')
    setAskLoading(true)
    setAiError(null)
    try {
      const answer = await window.daymark.askArchiveAI(days, rangeSpan.label, q)
      setQaHistory((prev) => [{ id: Date.now(), question: q, answer }, ...prev])
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI provider.')
    } finally {
      setAskLoading(false)
    }
  }

  const filteredJournalDays = useMemo(() => {
    const q = journalQuery.trim().toLowerCase()
    return journalList.filter((d) => {
      if (journalFilter === 'reflections' && !d.reflection.trim()) return false
      if (journalFilter === 'month' && !d.date.startsWith(monthKey)) return false
      if (!q) return true
      return (
        d.date.includes(q) ||
        d.headline.toLowerCase().includes(q) ||
        d.reflection.toLowerCase().includes(q) ||
        d.traces.some((t) => t.title.toLowerCase().includes(q))
      )
    })
  }, [journalList, journalFilter, journalQuery, monthKey])

  const filteredWeeklyList = useMemo(() => {
    const q = weeklyQuery.trim().toLowerCase()
    if (!q) return savedWeeklyList
    return savedWeeklyList.filter((w) => {
      const hay = [
        w.periodKey,
        w.periodLabel,
        w.themeTitle,
        w.narrative,
        w.closingQuote,
        ...w.energyChargers,
        ...w.sparks.map((s) => `${s.title} ${s.body} ${s.authorOrSource || ''}`)
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [savedWeeklyList, weeklyQuery])

  const filteredMonthlyList = useMemo(() => {
    const q = monthlyQuery.trim().toLowerCase()
    if (!q) return savedMonthlyList
    return savedMonthlyList.filter((m) => {
      const hay = [
        m.periodKey,
        m.periodLabel,
        m.monthTheme,
        m.letterMarkdown,
        m.highLowContrast,
        m.closingQuote,
        ...m.sparks.map((s) => `${s.title} ${s.body} ${s.authorOrSource || ''}`)
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [savedMonthlyList, monthlyQuery])

  const dailySparks = useMemo(() => {
    if (!dailyReview) return []
    if (dailyReview.sparks && dailyReview.sparks.length > 0) return dailyReview.sparks
    return dailyReview.spark ? [dailyReview.spark] : []
  }, [dailyReview])

  // Circadian Energy Curve geometry
  const W = 680
  const H = 190
  const PAD_L = 42
  const PAD_R = 16
  const PAD_T = 18
  const PAD_B = 28
  const plotW = W - PAD_L - PAD_R
  const plotH = H - PAD_T - PAD_B
  const zeroY = PAD_T + plotH * 0.56

  const curvePts = analytics.energyCurve.map((pt, idx) => ({
    x: PAD_L + (idx / 47) * plotW,
    y: zeroY - pt.score * (plotH * 0.44),
    pt
  }))
  const linePath = buildSmoothPath(curvePts)
  const areaPath =
    curvePts.length > 0
      ? `${linePath} L ${curvePts[curvePts.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)} L ${curvePts[0].x.toFixed(1)} ${zeroY.toFixed(1)} Z`
      : ''

  const rhythmSlice = analytics.dailyRhythm.slice(-14)
  const maxDayMin = Math.max(360, ...rhythmSlice.map((d) => d.totalMinutes))

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Header */}
      <div
        className="shrink-0 px-6 pt-5 pb-4 border-b flex flex-wrap items-center justify-between gap-4"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <h1 className="font-serif-editorial text-[26px] leading-tight text-[var(--ink-primary)]">
            Review & Reflection Studio
          </h1>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            Cleanly separated Daily, Weekly, and Monthly reflection archives — each stored in its own local space.
          </p>
        </div>

        <div
          className="flex items-center p-0.5 rounded-xl border text-xs"
          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
        >
          {(['day', 'week', 'month', 'year'] as ReviewRange[]).map((r) => {
            const active = range === r
            return (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className="px-3.5 py-1.5 rounded-lg capitalize font-medium transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                  boxShadow: active ? 'var(--shadow-subtle)' : 'none'
                }}
              >
                {r}
              </button>
            )
          })}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 pb-12">
        {/* ─── 1. FLAGSHIP FULL-WIDTH EDITORIAL REFLECTION STUDIO ─────────── */}
        <section
          className="rounded-2xl border overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-subtle)'
          }}
        >
          {/* Studio Top Navigation Bar */}
          <div
            className="px-6 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)'
            }}
          >
            <div className="flex items-center gap-3 flex-wrap">
              <div
                className="flex items-center p-0.5 rounded-xl border text-xs"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)'
                }}
              >
                {(
                  [
                    { id: 'daily', label: 'Daily Review', icon: Sun },
                    { id: 'weekly', label: 'Weekly Review', icon: Sparkles },
                    { id: 'monthly', label: 'Monthly Review', icon: Feather },
                    { id: 'ask', label: 'Ask Archive', icon: MessageSquareText }
                  ] as const
                ).map((t) => {
                  const Icon = t.icon
                  const active = studioTab === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setStudioTab(t.id)}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-medium transition-all cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                        color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                        boxShadow: active ? 'var(--shadow-subtle)' : 'none'
                      }}
                    >
                      <Icon size={12.5} style={{ color: active ? 'var(--accent-meridian)' : 'currentColor' }} />
                      <span>{t.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveView('settings')}
              className="font-mono-horology text-[10.5px] px-2.5 py-1 rounded-full border transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
              style={{
                borderColor: 'var(--border-hairline)',
                color: settings.ai.enabled ? 'var(--accent-meridian)' : 'var(--ink-tertiary)'
              }}
              title="Configure AI provider in Settings"
            >
              {settings.ai.enabled
                ? `${settings.ai.provider.toUpperCase()} · ${settings.ai.model}`
                : 'OFFLINE · CONFIGURE AI'}
            </button>
          </div>

          {/* Studio Body */}
          <div className="p-6 sm:p-7">
            {aiError && (
              <div
                className="mb-5 px-4 py-3 rounded-xl border text-xs leading-relaxed selectable"
                style={{
                  borderColor: 'rgba(223, 139, 98, 0.45)',
                  backgroundColor: 'var(--accent-meridian-soft)',
                  color: 'var(--ink-primary)'
                }}
              >
                {aiError}
              </div>
            )}

            {/* ── TAB 1: DAILY REVIEW & JOURNAL ARCHIVE (Separate from Weekly/Monthly) ── */}
            {studioTab === 'daily' && (
              <div className="grid grid-cols-1 lg:grid-cols-[285px_minmax(0,1fr)] gap-5 min-h-[460px]">
                {/* Left Pane: Chronological Daily Book Index */}
                <div
                  className="rounded-2xl border flex flex-col overflow-hidden max-h-[680px]"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)'
                  }}
                >
                  <div className="p-3 border-b space-y-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                    >
                      <Search size={12.5} className="text-[var(--ink-tertiary)] shrink-0" />
                      <input
                        value={journalQuery}
                        onChange={(e) => setJournalQuery(e.target.value)}
                        placeholder="Filter daily journals..."
                        className="flex-1 bg-transparent text-xs outline-none selectable"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      {(
                        [
                          { id: 'all', label: 'All Days' },
                          { id: 'reflections', label: 'Written' },
                          { id: 'month', label: monthKey }
                        ] as const
                      ).map((f) => {
                        const active = journalFilter === f.id
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setJournalFilter(f.id)}
                            className="flex-1 py-1 rounded-lg text-[10.5px] font-medium transition-colors cursor-pointer"
                            style={{
                              backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                              color: active ? 'var(--ink-primary)' : 'var(--ink-tertiary)'
                            }}
                          >
                            {f.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-2 space-y-1">
                    {filteredJournalDays.length === 0 ? (
                      <div className="py-10 text-center text-xs text-[var(--ink-tertiary)] px-3">
                        No matching days in this view.
                      </div>
                    ) : (
                      filteredJournalDays.map((entry) => {
                        const active = entry.date === journalActiveDate
                        const totalMin = entry.traces.reduce(
                          (a, t) => a + Math.max(0, t.endMin - t.startMin),
                          0
                        )
                        const hasReflection = entry.reflection.trim().length > 0
                        return (
                          <button
                            key={entry.date}
                            type="button"
                            onClick={() => setJournalActiveDate(entry.date)}
                            className="w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3"
                            style={{
                              backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                              borderColor: active ? 'var(--border-strong)' : 'transparent',
                              boxShadow: active ? 'var(--shadow-subtle)' : 'none'
                            }}
                          >
                            <div className="w-10 shrink-0 text-center pt-0.5">
                              <div className="font-serif-editorial text-[21px] leading-none text-[var(--ink-primary)]">
                                {entry.date.slice(8)}
                              </div>
                              <div className="font-mono-horology text-[9px] uppercase text-[var(--ink-tertiary)] mt-0.5">
                                {formatWeekdayShort(entry.date)}
                              </div>
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="font-mono-horology text-[10px] text-[var(--ink-tertiary)]">
                                  {entry.date.slice(0, 7)}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  {hasReflection && (
                                    <span
                                      className="w-1.5 h-1.5 rounded-full"
                                      style={{ backgroundColor: 'var(--accent-meridian)' }}
                                      title="Has personal journal"
                                    />
                                  )}
                                  <span className="font-mono-horology text-[10px] text-[var(--ink-tertiary)]">
                                    {formatDuration(totalMin)}
                                  </span>
                                </div>
                              </div>
                              <div className="font-italic-editorial text-[14px] text-[var(--ink-primary)] truncate mt-0.5">
                                {entry.headline || `${entry.traces.length} recorded traces`}
                              </div>
                              {hasReflection && (
                                <p className="text-[11px] text-[var(--ink-secondary)] line-clamp-1 mt-0.5">
                                  {entry.reflection.replace(/[#>*_`]/g, '').trim()}
                                </p>
                              )}
                            </div>
                          </button>
                        )
                      })
                    )}
                  </div>
                </div>

                {/* Right Pane: Personal Daily Journal + Dedicated AI Daily Review */}
                <div className="space-y-4 min-w-0">
                  {/* Card 1: Personal Daily Journal Page */}
                  <div
                    className="rounded-2xl border p-6 sm:p-7 space-y-5"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-hairline)'
                    }}
                  >
                    {journalActiveRecord ? (
                      <>
                        {/* Page Header */}
                        <div className="space-y-3 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2 font-mono-horology text-[11px] text-[var(--ink-tertiary)]">
                              <Calendar size={12} style={{ color: 'var(--accent-meridian)' }} />
                              <span>{journalActiveRecord.date}</span>
                              <span>·</span>
                              <span>
                                {formatDuration(
                                  journalActiveRecord.traces.reduce(
                                    (a, t) => a + Math.max(0, t.endMin - t.startMin),
                                    0
                                  )
                                )}{' '}
                                recorded
                              </span>
                              {journalSaveState === 'saved' && (
                                <span className="inline-flex items-center gap-1 text-[#5C7C66] ml-1">
                                  <Check size={11} />
                                  Saved
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                              {/* Guided Prompt Template Menu */}
                              <div className="relative" ref={templateMenuRef}>
                                <button
                                  type="button"
                                  onClick={() => setTemplateMenuOpen((o) => !o)}
                                  className="px-2.5 py-1 rounded-lg border text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                                  style={{ borderColor: 'var(--border-hairline)' }}
                                >
                                  + Prompt Template
                                </button>
                                {templateMenuOpen && (
                                  <div
                                    className="absolute right-0 mt-1.5 w-72 rounded-xl border p-1.5 z-30 space-y-1"
                                    style={{
                                      backgroundColor: 'var(--bg-surface)',
                                      borderColor: 'var(--border-strong)',
                                      boxShadow: 'var(--shadow-float)'
                                    }}
                                  >
                                    {JOURNAL_TEMPLATES.map((tpl) => (
                                      <button
                                        key={tpl.label}
                                        type="button"
                                        onClick={() => void handleInsertTemplate(tpl)}
                                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-subtle)] cursor-pointer transition-colors"
                                      >
                                        <div className="text-xs font-medium text-[var(--ink-primary)]">
                                          {tpl.label}
                                        </div>
                                        <div className="text-[10.5px] text-[var(--ink-tertiary)] mt-0.5">
                                          {tpl.subtitle}
                                        </div>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {/* Read / Edit Toggle */}
                              <div
                                className="flex items-center p-0.5 rounded-lg border text-[11px]"
                                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (journalDraft !== (journalActiveRecord.reflection || '')) {
                                      void handleSaveJournalDraft(journalDraft)
                                    }
                                    setJournalMode('read')
                                  }}
                                  className="flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer"
                                  style={{
                                    backgroundColor: journalMode === 'read' ? 'var(--bg-elevated)' : 'transparent',
                                    color: journalMode === 'read' ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                                  }}
                                >
                                  <BookOpen size={11} />
                                  <span>Read</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setJournalMode('edit')
                                    requestAnimationFrame(() => journalTextareaRef.current?.focus())
                                  }}
                                  className="flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer"
                                  style={{
                                    backgroundColor: journalMode === 'edit' ? 'var(--bg-elevated)' : 'transparent',
                                    color: journalMode === 'edit' ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                                  }}
                                >
                                  <Edit3 size={11} />
                                  <span>Edit</span>
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => void selectDate(journalActiveRecord.date, true)}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                                style={{ borderColor: 'var(--border-hairline)' }}
                                title="Open this day on the 24-hour timeline"
                              >
                                <span>Timeline</span>
                                <ArrowUpRight size={11} />
                              </button>
                            </div>
                          </div>

                          <div>
                            <h2 className="font-serif-editorial text-[26px] leading-tight text-[var(--ink-primary)]">
                              {formatEditorialDate(journalActiveRecord.date)}
                            </h2>
                            {journalActiveRecord.headline && (
                              <p className="font-italic-editorial text-[17.5px] text-[var(--ink-secondary)] mt-1">
                                “{journalActiveRecord.headline}”
                              </p>
                            )}
                          </div>

                          <DayMiniRibbon day={journalActiveRecord} catMap={catMap} />
                        </div>

                        {/* Journal Writing / Reading Area */}
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="font-mono-horology text-[10px] uppercase tracking-[0.12em] text-[var(--ink-tertiary)]">
                              Personal Daily Journal · Stored in days/{journalActiveRecord.date}.json
                            </span>
                            {journalMode === 'edit' && (
                              <button
                                type="button"
                                onClick={() => void handleSaveJournalDraft(journalDraft)}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-medium border hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] cursor-pointer"
                                style={{ borderColor: 'var(--border-strong)' }}
                              >
                                {journalSaveState === 'saving' ? 'Saving…' : 'Save Note'}
                              </button>
                            )}
                          </div>

                          {journalMode === 'read' && journalDraft.trim() ? (
                            <div
                              className="max-w-[720px] py-1 cursor-text"
                              onDoubleClick={() => setJournalMode('edit')}
                              title="Double-click to edit"
                            >
                              <EditorialMarkdown content={journalDraft} />
                            </div>
                          ) : (
                            <textarea
                              ref={journalTextareaRef}
                              value={journalDraft}
                              onChange={(e) => {
                                journalDirtyRef.current = true
                                setJournalDraft(e.target.value)
                              }}
                              onBlur={() => {
                                if (journalDraft !== (journalActiveRecord.reflection || '')) {
                                  void handleSaveJournalDraft(journalDraft)
                                }
                              }}
                              rows={8}
                              placeholder="Write a 2-minute evening note for this day (Markdown supported) — or click + Prompt Template above to insert a structured guide."
                              className="w-full p-4 rounded-xl border text-[14px] leading-[1.85] outline-none resize-y selectable focus:border-[var(--border-strong)]"
                              style={{
                                backgroundColor: 'var(--bg-surface)',
                                borderColor: 'var(--border-hairline)'
                              }}
                            />
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="py-12 text-center text-xs text-[var(--ink-tertiary)]">
                        Select any day from the archive on the left.
                      </div>
                    )}
                  </div>

                  {/* Card 2: Dedicated Evening AI Daily Review (saved separately in reviews/daily-YYYY-MM-DD.json) */}
                  <div
                    className="rounded-2xl border p-6 space-y-5"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-hairline)'
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-1.5 font-mono-horology text-[10px] uppercase tracking-[0.12em] text-[var(--accent-meridian)]">
                          <Sun size={12} />
                          <span>Evening AI Daily Review · {journalActiveDate}</span>
                        </div>
                        <p className="text-xs text-[var(--ink-secondary)] mt-1">
                          A quiet 1-day mirror noticing micro-wins and energy texture — archived independently from your personal journal.
                        </p>
                      </div>

                      {settings.ai.enabled ? (
                        <button
                          type="button"
                          disabled={dailyLoading}
                          onClick={() => void handleGenerateDaily()}
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium disabled:opacity-40 cursor-pointer"
                          style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                        >
                          <RefreshCw size={12} className={dailyLoading ? 'animate-spin' : ''} />
                          <span>
                            {dailyLoading
                              ? 'Reflecting on today…'
                              : dailyReview
                                ? 'Refresh Daily Review'
                                : 'Generate Daily Review'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveView('settings')}
                          className="px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer"
                          style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                        >
                          Connect AI in Settings
                        </button>
                      )}
                    </div>

                    {dailyLoading ? (
                      <div className="py-8 flex flex-col items-center justify-center text-center space-y-2">
                        <RefreshCw size={18} className="animate-spin" style={{ color: 'var(--accent-meridian)' }} />
                        <p className="font-italic-editorial text-[19px] text-[var(--ink-primary)]">
                          Sitting quietly with {formatShortDate(journalActiveDate)}…
                        </p>
                      </div>
                    ) : dailyReview ? (
                      <div className="space-y-5">
                        {/* Suggested Poetic Headline */}
                        {dailyReview.headlineSuggestion && (
                          <div
                            className="px-4 py-3 rounded-xl border flex flex-wrap items-center justify-between gap-3"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-hairline)'
                            }}
                          >
                            <div className="min-w-0">
                              <div className="font-mono-horology text-[9.5px] uppercase tracking-[0.12em] text-[var(--ink-tertiary)]">
                                Suggested Day Title
                              </div>
                              <div className="font-serif-editorial text-[20px] text-[var(--ink-primary)] leading-snug selectable">
                                “{dailyReview.headlineSuggestion}”
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleApplyDailyHeadline(dailyReview.headlineSuggestion)}
                              className="shrink-0 px-3 py-1.5 rounded-lg border text-[11px] font-medium hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] cursor-pointer"
                              style={{ borderColor: 'var(--border-strong)' }}
                            >
                              Apply as Day Headline
                            </button>
                          </div>
                        )}

                        {/* Narrative */}
                        <div className="max-w-[740px]">
                          <EditorialMarkdown content={dailyReview.reflection} />
                        </div>

                        {/* Micro-Wins */}
                        {dailyReview.microWins.length > 0 && (
                          <div className="space-y-2">
                            <div className="font-mono-horology text-[10px] uppercase tracking-[0.12em] text-[#5C7C66]">
                              Quiet Micro-Wins Noticed
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                              {dailyReview.microWins.map((win, idx) => (
                                <div
                                  key={idx}
                                  className="px-3.5 py-2.5 rounded-xl border text-[12.5px] leading-relaxed text-[var(--ink-primary)] flex items-start gap-2.5 selectable"
                                  style={{
                                    backgroundColor: 'var(--bg-surface)',
                                    borderColor: 'var(--border-hairline)'
                                  }}
                                >
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#5C7C66] mt-2 shrink-0" />
                                  <span>{win}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Evening Divergent Sparks & Curiosities */}
                        {dailySparks.length > 0 && (
                          <SparksGallery
                            sparks={dailySparks}
                            title="Evening Sparks · Unexpected Curiosities & Wide Horizons"
                          />
                        )}

                        {/* Closing Seal */}
                        {dailyReview.closingNote && (
                          <blockquote
                            className="pl-4 py-0.5 border-l-2 font-italic-editorial text-[19px] leading-snug text-[var(--ink-primary)] selectable"
                            style={{ borderColor: 'var(--accent-meridian)' }}
                          >
                            “{dailyReview.closingNote}”
                          </blockquote>
                        )}
                      </div>
                    ) : (
                      <div className="py-3 text-xs text-[var(--ink-tertiary)]">
                        Click <span className="text-[var(--ink-primary)] font-medium">Generate Daily Review</span> at the end of the day to synthesize a warm closing note, micro-wins, and one evening reading spark for {journalActiveDate}.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB 2: WEEKLY REVIEW (Two-Pane Editorial Archive & Reading Spread) ── */}
            {studioTab === 'weekly' && (
              <div className="grid grid-cols-1 lg:grid-cols-[285px_minmax(0,1fr)] gap-5 min-h-[500px]">
                {/* Left Pane: Searchable Weekly Archive Library */}
                <div
                  className="rounded-2xl border flex flex-col overflow-hidden max-h-[760px]"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)'
                  }}
                >
                  <div className="p-3 border-b space-y-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                    >
                      <Search size={12.5} className="text-[var(--ink-tertiary)] shrink-0" />
                      <input
                        value={weeklyQuery}
                        onChange={(e) => setWeeklyQuery(e.target.value)}
                        placeholder="Search weeks, themes, sparks..."
                        className="flex-1 bg-transparent text-xs outline-none selectable"
                      />
                    </div>

                    {/* Stepper to jump to any week */}
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => setWeekAnchor((d) => addDays(d, -7))}
                        className="w-7 h-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer shrink-0"
                        style={{ borderColor: 'var(--border-hairline)' }}
                        title="Previous week"
                      >
                        <ChevronLeft size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setWeekAnchor(toDateKey())}
                        className="flex-1 px-2 py-1 rounded-lg border text-[10.5px] font-mono-horology text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer truncate"
                        style={{ borderColor: 'var(--border-hairline)' }}
                        title="Jump to current week"
                      >
                        {weekPeriodLabel}
                      </button>
                      <button
                        type="button"
                        onClick={() => setWeekAnchor((d) => addDays(d, 7))}
                        className="w-7 h-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer shrink-0"
                        style={{ borderColor: 'var(--border-hairline)' }}
                        title="Next week"
                      >
                        <ChevronRight size={13} />
                      </button>
                    </div>

                    <div className="flex items-center justify-between px-0.5">
                      <span className="font-mono-horology text-[9.5px] uppercase tracking-[0.1em] text-[var(--ink-tertiary)]">
                        Weekly Archive ({savedWeeklyList.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setWeekAnchor(toDateKey())}
                        className="text-[10.5px] text-[var(--accent-meridian)] hover:underline cursor-pointer"
                      >
                        This Week
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                    {!weeklyReview && (
                      <div
                        className="p-2.5 rounded-xl border border-dashed text-left space-y-0.5"
                        style={{
                          borderColor: 'var(--accent-meridian)',
                          backgroundColor: 'var(--accent-meridian-soft)'
                        }}
                      >
                        <div className="font-mono-horology text-[10px] text-[var(--accent-meridian)]">
                          {weekPeriodLabel} · Selected
                        </div>
                        <div className="text-[11.5px] text-[var(--ink-primary)] font-medium">
                          Not yet composed
                        </div>
                        <div className="text-[10.5px] text-[var(--ink-secondary)]">
                          Click Generate on the right to archive this week.
                        </div>
                      </div>
                    )}

                    {filteredWeeklyList.length === 0 ? (
                      <div className="py-10 text-center text-xs text-[var(--ink-tertiary)] px-3">
                        {savedWeeklyList.length === 0
                          ? 'Generated weekly reviews will collect here like magazine issues.'
                          : 'No archived weeks match your search.'}
                      </div>
                    ) : (
                      filteredWeeklyList.map((item) => {
                        const active = item.periodKey === weekPeriodKey
                        const startAnchor = item.periodKey.split('_')[0]
                        const yearStr = startAnchor.slice(0, 4)
                        return (
                          <button
                            key={item.periodKey}
                            type="button"
                            onClick={() => setWeekAnchor(startAnchor)}
                            className="w-full text-left p-3 rounded-xl border transition-all cursor-pointer space-y-1"
                            style={{
                              backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                              borderColor: active ? 'var(--border-strong)' : 'transparent',
                              boxShadow: active ? 'var(--shadow-subtle)' : 'none'
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono-horology text-[10px] text-[var(--ink-tertiary)]">
                                {item.periodLabel} · {yearStr}
                              </span>
                              {item.sparks.length > 0 && (
                                <span
                                  className="font-mono-horology text-[9.5px] px-1.5 py-0.5 rounded-full"
                                  style={{
                                    backgroundColor: 'var(--bg-subtle)',
                                    color: 'var(--accent-meridian)'
                                  }}
                                >
                                  ✦ {item.sparks.length}
                                </span>
                              )}
                            </div>
                            <div className="font-serif-editorial text-[16px] leading-snug text-[var(--ink-primary)] line-clamp-2">
                              {item.themeTitle}
                            </div>
                            {item.narrative && (
                              <p className="text-[11px] text-[var(--ink-secondary)] line-clamp-2 leading-relaxed">
                                {item.narrative.replace(/[#>*_`]/g, '').trim()}
                              </p>
                            )}
                          </button>
                        )
                      })
                    )}
                  </div>
                </div>

                {/* Right Pane: Weekly Editorial Reading Spread */}
                <div
                  className="rounded-2xl border p-6 sm:p-7 space-y-6 min-w-0"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)'
                  }}
                >
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div>
                      <div className="font-mono-horology text-[10.5px] uppercase tracking-[0.12em] text-[var(--accent-meridian)]">
                        Weekly Edition · {weekPeriodLabel}
                      </div>
                      <div className="text-[11px] text-[var(--ink-tertiary)] mt-0.5">
                        Archived independently in reviews/weekly-{weekPeriodKey}.json
                      </div>
                    </div>

                    {settings.ai.enabled ? (
                      <button
                        type="button"
                        disabled={weeklyLoading}
                        onClick={() => void handleGenerateWeekly()}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium disabled:opacity-40 cursor-pointer"
                        style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                      >
                        <RefreshCw size={12.5} className={weeklyLoading ? 'animate-spin' : ''} />
                        <span>
                          {weeklyLoading
                            ? 'Composing weekly review…'
                            : weeklyReview
                              ? 'Refresh Weekly Review'
                              : 'Generate Weekly Review'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveView('settings')}
                        className="px-4 py-2 rounded-xl text-xs font-medium cursor-pointer"
                        style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                      >
                        Connect DeepSeek / AI in Settings
                      </button>
                    )}
                  </div>

                  {weeklyLoading ? (
                    <div className="py-12 flex flex-col items-center justify-center text-center space-y-2.5">
                      <RefreshCw size={20} className="animate-spin" style={{ color: 'var(--accent-meridian)' }} />
                      <p className="font-italic-editorial text-[21px] text-[var(--ink-primary)]">
                        Curating stories & curiosities for {weekPeriodLabel}…
                      </p>
                      <p className="text-xs text-[var(--ink-tertiary)]">
                        Auditing what charged your spirit and gathering wide-ranging intellectual sparks
                      </p>
                    </div>
                  ) : weeklyReview ? (
                    <div className="space-y-6">
                      {/* Chapter Header + Narrative */}
                      <div className="max-w-[780px] space-y-3">
                        <h2 className="font-serif-editorial text-[30px] leading-[1.15] text-[var(--ink-primary)] selectable">
                          {weeklyReview.themeTitle}
                        </h2>
                        <EditorialMarkdown content={weeklyReview.narrative} />
                      </div>

                      {/* Divergent Sparks & Curiosities — Elevated Front and Center */}
                      <SparksGallery
                        sparks={weeklyReview.sparks}
                        title="Divergent Sparks · Curiosities, True Stories & Reading Rabbit Holes"
                      />

                      {/* Stoic Energy Audit: Chargers vs Gentle Release */}
                      {(weeklyReview.energyChargers.length > 0 || weeklyReview.gentleRelease.length > 0) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div
                            className="p-5 rounded-2xl border space-y-3"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-hairline)'
                            }}
                          >
                            <div className="flex items-center gap-2 font-mono-horology text-[10.5px] uppercase tracking-[0.1em] text-[#5C7C66]">
                              <Flame size={12.5} />
                              <span>What Charged Your Spirit</span>
                            </div>
                            <ul className="space-y-2">
                              {weeklyReview.energyChargers.map((item, i) => (
                                <li
                                  key={i}
                                  className="flex items-start gap-2.5 text-[13px] leading-[1.7] text-[var(--ink-primary)]/90 selectable"
                                >
                                  <span className="w-1.5 h-1.5 rounded-full mt-2.5 shrink-0 bg-[#5C7C66]" />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div
                            className="p-5 rounded-2xl border space-y-3"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-hairline)'
                            }}
                          >
                            <div className="flex items-center gap-2 font-mono-horology text-[10.5px] uppercase tracking-[0.1em] text-[var(--accent-meridian)]">
                              <Wind size={12.5} />
                              <span>Permission to Release</span>
                            </div>
                            <ul className="space-y-2">
                              {weeklyReview.gentleRelease.map((item, i) => (
                                <li
                                  key={i}
                                  className="flex items-start gap-2.5 text-[13px] leading-[1.7] text-[var(--ink-primary)]/90 selectable"
                                >
                                  <span
                                    className="w-1.5 h-1.5 rounded-full mt-2.5 shrink-0"
                                    style={{ backgroundColor: 'var(--accent-meridian)' }}
                                  />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      )}

                      {/* Next Week 15-Minute Micro-Experiment */}
                      {weeklyReview.nextWeekExperiment && (
                        <div
                          className="p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-strong)'
                          }}
                        >
                          <div className="space-y-1 max-w-[740px]">
                            <div className="font-mono-horology text-[10px] uppercase tracking-[0.12em] text-[var(--ink-tertiary)]">
                              Next Week’s 15-Minute Experiment
                            </div>
                            <p className="text-[13.5px] leading-relaxed text-[var(--ink-primary)] selectable">
                              {weeklyReview.nextWeekExperiment}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Closing Quote */}
                      <div
                        className="pt-5 border-t flex flex-wrap items-center justify-between gap-4"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <blockquote
                          className="pl-4 py-0.5 border-l-2 font-italic-editorial text-[20px] leading-snug text-[var(--ink-primary)] max-w-[720px] selectable"
                          style={{ borderColor: 'var(--accent-meridian)' }}
                        >
                          “{weeklyReview.closingQuote}”
                        </blockquote>
                      </div>
                    </div>
                  ) : (
                    <div className="py-10 max-w-[640px] space-y-3">
                      <h3 className="font-serif-editorial text-[26px] leading-snug text-[var(--ink-primary)]">
                        A humane weekly salon — never a dry timesheet.
                      </h3>
                      <p className="text-[13.5px] leading-[1.8] text-[var(--ink-secondary)]">
                        Pairs a light Stoic Energy Audit with{' '}
                        <strong className="font-medium text-[var(--ink-primary)]">divergent curiosities, unexpected science & history rabbit holes, true stories, and reading sparks</strong>{' '}
                        inspired laterally by your week (<span className="font-mono-horology">{weekPeriodLabel}</span>). Every edition is indexed permanently on the left for effortless browsing.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── TAB 3: MONTHLY REVIEW (Two-Pane Monograph Library & Reading Spread) ── */}
            {studioTab === 'monthly' && (
              <div className="grid grid-cols-1 lg:grid-cols-[285px_minmax(0,1fr)] gap-5 min-h-[500px]">
                {/* Left Pane: Searchable Monthly Monograph Shelf */}
                <div
                  className="rounded-2xl border flex flex-col overflow-hidden max-h-[760px]"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)'
                  }}
                >
                  <div className="p-3 border-b space-y-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                    >
                      <Search size={12.5} className="text-[var(--ink-tertiary)] shrink-0" />
                      <input
                        value={monthlyQuery}
                        onChange={(e) => setMonthlyQuery(e.target.value)}
                        placeholder="Search chapters, books, ideas..."
                        className="flex-1 bg-transparent text-xs outline-none selectable"
                      />
                    </div>

                    {/* Month Stepper */}
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => setMonthKey((m) => shiftMonth(m, -1))}
                        className="w-7 h-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer shrink-0"
                        style={{ borderColor: 'var(--border-hairline)' }}
                        title="Previous month"
                      >
                        <ChevronLeft size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setMonthKey(toDateKey().slice(0, 7))}
                        className="flex-1 px-2 py-1 rounded-lg border text-[11px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer truncate"
                        style={{ borderColor: 'var(--border-hairline)' }}
                        title="Jump to current month"
                      >
                        {monthLabel}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMonthKey((m) => shiftMonth(m, 1))}
                        className="w-7 h-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer shrink-0"
                        style={{ borderColor: 'var(--border-hairline)' }}
                        title="Next month"
                      >
                        <ChevronRight size={13} />
                      </button>
                    </div>

                    <div className="flex items-center justify-between px-0.5">
                      <span className="font-mono-horology text-[9.5px] uppercase tracking-[0.1em] text-[var(--ink-tertiary)]">
                        Monthly Chapters ({savedMonthlyList.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setMonthKey(toDateKey().slice(0, 7))}
                        className="text-[10.5px] text-[var(--accent-meridian)] hover:underline cursor-pointer"
                      >
                        This Month
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                    {!monthlyReview && (
                      <div
                        className="p-2.5 rounded-xl border border-dashed text-left space-y-0.5"
                        style={{
                          borderColor: 'var(--accent-meridian)',
                          backgroundColor: 'var(--accent-meridian-soft)'
                        }}
                      >
                        <div className="font-mono-horology text-[10px] text-[var(--accent-meridian)]">
                          {monthLabel} · Selected
                        </div>
                        <div className="text-[11.5px] text-[var(--ink-primary)] font-medium">
                          Chapter not yet written
                        </div>
                        <div className="text-[10.5px] text-[var(--ink-secondary)]">
                          Click Generate on the right to compose this month.
                        </div>
                      </div>
                    )}

                    {filteredMonthlyList.length === 0 ? (
                      <div className="py-10 text-center text-xs text-[var(--ink-tertiary)] px-3">
                        {savedMonthlyList.length === 0
                          ? 'Completed monthly chapters will assemble here as a personal monograph shelf.'
                          : 'No archived chapters match your search.'}
                      </div>
                    ) : (
                      filteredMonthlyList.map((item) => {
                        const active = item.periodKey === monthKey
                        const [yStr, mStr] = item.periodKey.split('-')
                        const shortMon = new Date(Number(yStr), Number(mStr) - 1, 15).toLocaleDateString('en-US', {
                          month: 'short'
                        })
                        return (
                          <button
                            key={item.periodKey}
                            type="button"
                            onClick={() => setMonthKey(item.periodKey)}
                            className="w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3"
                            style={{
                              backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                              borderColor: active ? 'var(--border-strong)' : 'transparent',
                              boxShadow: active ? 'var(--shadow-subtle)' : 'none'
                            }}
                          >
                            <div className="w-11 shrink-0 text-center pt-0.5">
                              <div className="font-serif-editorial text-[19px] leading-none text-[var(--ink-primary)]">
                                {shortMon}
                              </div>
                              <div className="font-mono-horology text-[9.5px] text-[var(--ink-tertiary)] mt-1">
                                {yStr}
                              </div>
                            </div>
                            <div className="flex-1 min-w-0 space-y-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="font-serif-editorial text-[15.5px] leading-snug text-[var(--ink-primary)] truncate">
                                  {item.monthTheme}
                                </span>
                                {item.sparks.length > 0 && (
                                  <span
                                    className="font-mono-horology text-[9.5px] px-1.5 py-0.5 rounded-full shrink-0"
                                    style={{
                                      backgroundColor: 'var(--bg-subtle)',
                                      color: 'var(--accent-meridian)'
                                    }}
                                  >
                                    ✦ {item.sparks.length}
                                  </span>
                                )}
                              </div>
                              {item.letterMarkdown && (
                                <p className="text-[11px] text-[var(--ink-secondary)] line-clamp-2 leading-relaxed">
                                  {item.letterMarkdown.replace(/[#>*_`]/g, '').trim()}
                                </p>
                              )}
                            </div>
                          </button>
                        )
                      })
                    )}
                  </div>
                </div>

                {/* Right Pane: Monthly Monograph Reading Spread */}
                <div
                  className="rounded-2xl border p-6 sm:p-7 space-y-6 min-w-0"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)'
                  }}
                >
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div>
                      <div className="font-mono-horology text-[10.5px] uppercase tracking-[0.14em] text-[var(--accent-meridian)]">
                        Monthly Monograph · {monthLabel}
                      </div>
                      <div className="text-[11px] text-[var(--ink-tertiary)] mt-0.5">
                        Archived independently in reviews/monthly-{monthKey}.json
                      </div>
                    </div>

                    {settings.ai.enabled ? (
                      <button
                        type="button"
                        disabled={monthlyLoading}
                        onClick={() => void handleGenerateMonthly()}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium disabled:opacity-40 cursor-pointer"
                        style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                      >
                        <Feather size={12.5} />
                        <span>
                          {monthlyLoading
                            ? 'Composing monthly chapter…'
                            : monthlyReview
                              ? 'Refresh Monthly Review'
                              : 'Generate Monthly Review'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveView('settings')}
                        className="px-4 py-2 rounded-xl text-xs font-medium cursor-pointer"
                        style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                      >
                        Connect DeepSeek / AI in Settings
                      </button>
                    )}
                  </div>

                  {monthlyLoading ? (
                    <div className="py-12 flex flex-col items-center justify-center text-center space-y-2.5">
                      <RefreshCw size={20} className="animate-spin" style={{ color: 'var(--accent-meridian)' }} />
                      <p className="font-italic-editorial text-[21px] text-[var(--ink-primary)]">
                        Closing the chapter on {monthLabel}…
                      </p>
                    </div>
                  ) : monthlyReview ? (
                    <div className="space-y-6">
                      {/* Chapter Title + Intimate Editorial Letter */}
                      <div className="max-w-[780px] space-y-4">
                        <h2 className="font-serif-editorial text-[32px] leading-[1.12] text-[var(--ink-primary)] selectable">
                          {monthlyReview.monthTheme}
                        </h2>
                        <EditorialMarkdown content={monthlyReview.letterMarkdown} />
                      </div>

                      {/* Monthly Divergent Cultural Companions */}
                      <SparksGallery
                        sparks={monthlyReview.sparks}
                        title="Cultural Companions · Curiosities, Stories, Books & Cross-Disciplinary Lenses"
                      />

                      {/* YearCompass High / Low Contrast Lens */}
                      {monthlyReview.highLowContrast && (
                        <div
                          className="p-5 rounded-2xl border space-y-2 max-w-[820px]"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-strong)'
                          }}
                        >
                          <div className="font-mono-horology text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-tertiary)]">
                            YearCompass Contrast · High Point vs. Low Fog
                          </div>
                          <p className="text-[13.5px] leading-[1.8] text-[var(--ink-primary)] selectable">
                            {monthlyReview.highLowContrast}
                          </p>
                        </div>
                      )}

                      {/* YearCompass Keeps vs Goodbyes */}
                      {(monthlyReview.keepForward.length > 0 || monthlyReview.leaveBehind.length > 0) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div
                            className="p-5 rounded-2xl border space-y-3"
                            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                          >
                            <div className="font-mono-horology text-[10.5px] uppercase tracking-[0.12em] text-[#5C7C66]">
                              Carry Into Next Month
                            </div>
                            <ul className="space-y-2">
                              {monthlyReview.keepForward.map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5 text-[13px] leading-[1.7] selectable">
                                  <span className="font-mono-horology text-[11px] text-[#5C7C66] mt-0.5">
                                    0{i + 1}
                                  </span>
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div
                            className="p-5 rounded-2xl border space-y-3"
                            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                          >
                            <div className="font-mono-horology text-[10.5px] uppercase tracking-[0.12em] text-[var(--accent-meridian)]">
                              Leave Gently Behind
                            </div>
                            <ul className="space-y-2">
                              {monthlyReview.leaveBehind.map((item, i) => (
                                <li key={i} className="flex items-start gap-2.5 text-[13px] leading-[1.7] selectable">
                                  <span
                                    className="font-mono-horology text-[11px] mt-0.5"
                                    style={{ color: 'var(--accent-meridian)' }}
                                  >
                                    0{i + 1}
                                  </span>
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      )}

                      {/* Closing Seal */}
                      <div
                        className="pt-5 border-t flex flex-wrap items-center justify-between gap-4"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <blockquote
                          className="pl-4 py-0.5 border-l-2 font-italic-editorial text-[20px] leading-snug text-[var(--ink-primary)] max-w-[720px] selectable"
                          style={{ borderColor: 'var(--accent-meridian)' }}
                        >
                          “{monthlyReview.closingQuote}”
                        </blockquote>
                      </div>
                    </div>
                  ) : (
                    <div className="py-10 max-w-[640px] space-y-3">
                      <h3 className="font-serif-editorial text-[26px] leading-snug text-[var(--ink-primary)]">
                        Close {monthLabel} as a coherent chapter of your life.
                      </h3>
                      <p className="text-[13.5px] leading-[1.8] text-[var(--ink-secondary)]">
                        Zooms out beyond daily timetables using <strong className="font-medium text-[var(--ink-primary)]">YearCompass</strong> principles—weaving a literary monthly letter alongside 4 cross-disciplinary curiosities, true stories, books, and fresh mental models. Every monthly chapter stays permanently searchable in the shelf on the left.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── TAB 4: ASK YOUR ARCHIVE ── */}
            {studioTab === 'ask' && (
              <div className="space-y-5">
                {!settings.ai.enabled ? (
                  <div className="py-4 space-y-3">
                    <p className="text-[13.5px] text-[var(--ink-secondary)]">
                      Enable DeepSeek, Ollama, or your BYOK provider in Settings to ask soulful questions directly against your local archive.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveView('settings')}
                      className="px-4 py-2 rounded-xl text-xs font-medium cursor-pointer"
                      style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                    >
                      Open AI Settings
                    </button>
                  </div>
                ) : (
                  <>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        void handleAskArchive()
                      }}
                      className="flex items-center gap-3 px-4 py-3 rounded-2xl border focus-within:border-[var(--border-strong)] transition-colors"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-hairline)'
                      }}
                    >
                      <input
                        value={askInput}
                        onChange={(e) => setAskInput(e.target.value)}
                        placeholder={`Ask about ${rangeSpan.label} in English or 中文 — ask for stories, book recs, or hidden patterns...`}
                        className="flex-1 bg-transparent text-[13.5px] outline-none selectable"
                      />
                      <button
                        type="submit"
                        disabled={!askInput.trim() || askLoading}
                        className="shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium disabled:opacity-35 cursor-pointer"
                        style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                      >
                        <Send size={12} />
                        <span>{askLoading ? 'Thinking…' : 'Ask'}</span>
                      </button>
                    </form>

                    <div className="flex flex-wrap gap-2">
                      {ASK_STARTERS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          disabled={askLoading}
                          onClick={() => void handleAskArchive(q)}
                          className="px-3 py-1.5 rounded-full border text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer disabled:opacity-40"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        >
                          {q}
                        </button>
                      ))}
                    </div>

                    {qaHistory.length > 0 && (
                      <div className="space-y-4 pt-2">
                        {qaHistory.map((turn) => (
                          <article
                            key={turn.id}
                            className="p-5 rounded-2xl border space-y-4"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-hairline)'
                            }}
                          >
                            <div
                              className="flex items-start justify-between gap-4 border-b pb-3"
                              style={{ borderColor: 'var(--border-hairline)' }}
                            >
                              <h4 className="font-serif-editorial text-[19px] leading-snug text-[var(--ink-primary)]">
                                {turn.question}
                              </h4>
                            </div>
                            <div className="max-w-[780px]">
                              <EditorialMarkdown content={turn.answer} />
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        {/* ─── 2. KPI TELEMETRY STRIP ─────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            {
              label: 'Recorded Time',
              value: formatDuration(analytics.totalMinutes),
              sub: `${analytics.activeDays} active ${analytics.activeDays === 1 ? 'day' : 'days'} · ${rangeSpan.label}`
            },
            {
              label: 'Daily Average',
              value: formatDuration(analytics.averageMinutesPerActiveDay),
              sub: 'across recorded days'
            },
            {
              label: 'Deepest Focus Block',
              value: analytics.longestFocusMinutes > 0 ? formatDuration(analytics.longestFocusMinutes) : '—',
              sub: 'longest continuous high-focus trace'
            },
            {
              label: 'Peak Energy Window',
              value: analytics.peakEnergyWindow || 'Gathering data',
              sub: 'derived passively from categories'
            }
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="p-4 rounded-2xl border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                boxShadow: 'var(--shadow-subtle)'
              }}
            >
              <div className="text-[10.5px] uppercase tracking-[0.08em] font-medium text-[var(--ink-tertiary)]">
                {kpi.label}
              </div>
              <div className="mt-2 font-mono-horology text-[21px] font-medium text-[var(--ink-primary)] leading-tight">
                {kpi.value}
              </div>
              <div className="mt-1 text-[11px] text-[var(--ink-secondary)]">{kpi.sub}</div>
            </div>
          ))}
        </div>

        {/* ─── 3. CIRCADIAN ENERGY CURVE ──────────────────────────────────── */}
        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            boxShadow: 'var(--shadow-subtle)'
          }}
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-serif-editorial text-[21px] leading-none text-[var(--ink-primary)]">
                Circadian Energy Curve
              </h2>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Automatically averaged from your category energy signatures across 24 hours — no manual scoring needed.
              </p>
            </div>
            {hoveredBucket && (
              <div
                className="font-mono-horology text-xs px-3 py-1 rounded-full border"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                {hoveredBucket.label} ·{' '}
                <span style={{ color: 'var(--accent-meridian)' }}>
                  {hoveredBucket.score > 0.35
                    ? 'High Focus'
                    : hoveredBucket.score > 0.1
                      ? 'Restorative'
                      : hoveredBucket.score < -0.15
                        ? 'Low Energy'
                        : 'Steady'}
                </span>
              </div>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto max-h-[210px]">
              <defs>
                <linearGradient id="energyFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent-meridian)" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="var(--accent-meridian)" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              <text x={PAD_L - 8} y={PAD_T + 8} textAnchor="end" fontSize="9.5" fill="var(--ink-tertiary)" fontFamily="IBM Plex Mono, monospace">
                High
              </text>
              <text x={PAD_L - 8} y={zeroY + 3} textAnchor="end" fontSize="9.5" fill="var(--ink-tertiary)" fontFamily="IBM Plex Mono, monospace">
                Calm
              </text>
              <text x={PAD_L - 8} y={H - PAD_B - 2} textAnchor="end" fontSize="9.5" fill="var(--ink-tertiary)" fontFamily="IBM Plex Mono, monospace">
                Low
              </text>

              <line
                x1={PAD_L}
                y1={zeroY}
                x2={W - PAD_R}
                y2={zeroY}
                stroke="var(--border-strong)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />

              {[0, 4, 8, 12, 16, 20, 24].map((h) => {
                const x = PAD_L + (h / 24) * plotW
                return (
                  <g key={h}>
                    <line
                      x1={x}
                      y1={PAD_T}
                      x2={x}
                      y2={H - PAD_B}
                      stroke="var(--border-hairline)"
                      strokeWidth="1"
                    />
                    <text
                      x={x}
                      y={H - 9}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="var(--ink-tertiary)"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {`${String(h).padStart(2, '0')}:00`}
                    </text>
                  </g>
                )
              })}

              {areaPath && <path d={areaPath} fill="url(#energyFill)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="var(--accent-meridian)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              )}

              {curvePts.map(({ x, y, pt }) => (
                <g key={pt.bucketIndex}>
                  <rect
                    x={x - plotW / 96}
                    y={PAD_T}
                    width={plotW / 48}
                    height={plotH}
                    fill="transparent"
                    onMouseEnter={() => setHoveredBucket(pt)}
                    onMouseLeave={() => setHoveredBucket(null)}
                  />
                  {hoveredBucket?.bucketIndex === pt.bucketIndex && (
                    <circle
                      cx={x}
                      cy={y}
                      r={4}
                      fill="var(--accent-meridian)"
                      stroke="var(--bg-surface)"
                      strokeWidth="2"
                    />
                  )}
                </g>
              ))}
            </svg>
          </div>
        </div>

        {/* ─── 4. 30-DAY MOMENTUM & 7-DAY MOVING AVERAGE TRENDLINE ────────── */}
        {trendAnalytics.momentumTrend.length >= 2 && (() => {
          const pts = trendAnalytics.momentumTrend
          const maxM = Math.max(360, ...pts.map((p) => p.totalMinutes))
          const tw = 680
          const th = 164
          const pl = 42
          const pr = 16
          const ptTop = 16
          const pb = 26
          const pw = tw - pl - pr
          const ph = th - ptTop - pb
          const stepX = pw / Math.max(1, pts.length - 1)

          const avgTotalPts = pts.map((p, idx) => ({
            x: pl + idx * stepX,
            y: ptTop + ph - (p.movingAvgTotal / maxM) * ph
          }))
          const avgFocusPts = pts.map((p, idx) => ({
            x: pl + idx * stepX,
            y: ptTop + ph - (p.movingAvgFocus / maxM) * ph
          }))

          return (
            <div
              className="p-5 rounded-2xl border space-y-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                boxShadow: 'var(--shadow-subtle)'
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif-editorial text-[21px] leading-none text-[var(--ink-primary)]">
                    30-Day Momentum & 7-Day Moving Average
                  </h2>
                  <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                    Daily logged volume with smooth 7-day rolling averages for total steadiness and deep focus.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-[11px] font-mono-horology text-[var(--ink-secondary)]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-[2px] rounded-full" style={{ backgroundColor: 'var(--accent-meridian)' }} />
                    7d Avg Total
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-[2px] rounded-full" style={{ backgroundColor: '#4F6D8A' }} />
                    7d Avg Focus
                  </span>
                </div>
              </div>

              <svg viewBox={`0 0 ${tw} ${th}`} className="w-full h-auto max-h-[180px]">
                {[0, 0.5, 1].map((frac) => {
                  const y = ptTop + ph - frac * ph
                  return (
                    <g key={frac}>
                      <line x1={pl} y1={y} x2={tw - pr} y2={y} stroke="var(--border-hairline)" strokeWidth="1" />
                      <text
                        x={pl - 8}
                        y={y + 3}
                        textAnchor="end"
                        fontSize="9.5"
                        fill="var(--ink-tertiary)"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {`${Math.round((maxM * frac) / 60)}h`}
                      </text>
                    </g>
                  )
                })}

                {pts.map((p, idx) => {
                  const x = pl + idx * stepX
                  const barW = Math.max(4, Math.min(14, stepX * 0.55))
                  const h = (p.totalMinutes / maxM) * ph
                  return (
                    <rect
                      key={p.date}
                      x={x - barW / 2}
                      y={ptTop + ph - h}
                      width={barW}
                      height={Math.max(1.5, h)}
                      rx="2"
                      fill="var(--bg-muted)"
                      opacity="0.7"
                    >
                      <title>{`${p.date}: ${formatDuration(p.totalMinutes)} total · ${formatDuration(p.focusMinutes)} focus`}</title>
                    </rect>
                  )
                })}

                <path d={buildSmoothPath(avgFocusPts)} fill="none" stroke="#4F6D8A" strokeWidth="2" strokeLinecap="round" />
                <path d={buildSmoothPath(avgTotalPts)} fill="none" stroke="var(--accent-meridian)" strokeWidth="2.3" strokeLinecap="round" />

                <text x={pl} y={th - 6} fontSize="9.5" fill="var(--ink-tertiary)" fontFamily="IBM Plex Mono, monospace">
                  {pts[0].date.slice(5)}
                </text>
                <text x={tw - pr} y={th - 6} textAnchor="end" fontSize="9.5" fill="var(--ink-tertiary)" fontFamily="IBM Plex Mono, monospace">
                  {pts[pts.length - 1].date.slice(5)}
                </text>
              </svg>
            </div>
          )
        })()}

        {/* ─── 5. TIME BY CATEGORY & DAILY RHYTHM ─────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <h2 className="font-serif-editorial text-[21px] leading-none text-[var(--ink-primary)]">
              Time by Category
            </h2>
            {analytics.categoryBreakdown.length === 0 ? (
              <p className="text-xs text-[var(--ink-tertiary)] py-6">
                No recorded traces in this window yet.
              </p>
            ) : (
              <div className="space-y-3">
                {analytics.categoryBreakdown.map(({ category, minutes, percentage, traceCount }) => (
                  <div key={category.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-medium text-[var(--ink-primary)]">
                        <CategoryIcon name={category.icon} size={13} style={{ color: category.color }} />
                        <span>{category.name}</span>
                        <span className="text-[11px] font-normal text-[var(--ink-tertiary)]">
                          · {traceCount} {traceCount === 1 ? 'trace' : 'traces'}
                        </span>
                      </span>
                      <span className="font-mono-horology text-[11.5px] text-[var(--ink-secondary)]">
                        {formatDuration(minutes)} ({Math.round(percentage)}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(2, percentage)}%`, backgroundColor: category.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div
            className="p-5 rounded-2xl border space-y-4 flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <h2 className="font-serif-editorial text-[21px] leading-none text-[var(--ink-primary)]">
              Daily Rhythm
            </h2>
            {rhythmSlice.length === 0 ? (
              <p className="text-xs text-[var(--ink-tertiary)] py-6">
                Recorded days in this range will stack cleanly here.
              </p>
            ) : (
              <div className="flex items-end gap-2 h-[170px] pt-4">
                {rhythmSlice.map((pt) => (
                  <div key={pt.date} className="flex-1 flex flex-col items-center h-full justify-end gap-1.5 min-w-0">
                    <div
                      className="w-full max-w-[26px] flex flex-col-reverse rounded-md overflow-hidden"
                      style={{ height: `${Math.max(4, (pt.totalMinutes / maxDayMin) * 136)}px` }}
                      title={`${pt.date}: ${formatDuration(pt.totalMinutes)}`}
                    >
                      {categories.map((cat) => {
                        const mins = pt.byCategory[cat.id] || 0
                        if (mins <= 0) return null
                        return (
                          <div
                            key={cat.id}
                            style={{
                              height: `${(mins / Math.max(1, pt.totalMinutes)) * 100}%`,
                              backgroundColor: cat.color
                            }}
                          />
                        )
                      })}
                    </div>
                    <span className="font-mono-horology text-[9.5px] text-[var(--ink-tertiary)] truncate">
                      {pt.date.slice(8)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
