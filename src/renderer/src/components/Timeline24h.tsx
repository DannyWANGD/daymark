import { ArrowRight, Calendar, Camera, Check, Copy, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  addDays,
  clampMinute,
  formatDuration,
  formatMin,
  formatShortDate,
  formatWeekdayShort,
  getEffectiveEndMin,
  getNowMinutes,
  hexToRgba,
  snapMinute
} from '@shared/time'
import type {
  CalendarOverlayEvent,
  Category,
  DayRecord,
  PlanBlock,
  TimelineDensity,
  TraceEntry
} from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { CategoryIcon } from './CategoryIcon'

const DENSITY_PX: Record<TimelineDensity, number> = {
  compact: 46,
  balanced: 60,
  expanded: 84
}

interface PositionedTrace {
  trace: TraceEntry
  effectiveEnd: number
  col: number
  totalCols: number
}

interface GapInterval {
  startMin: number
  endMin: number
}

function layoutTraces(traces: TraceEntry[], isToday: boolean, nowMin: number): PositionedTrace[] {
  const sorted = [...traces]
    .map((trace) => ({
      trace,
      effectiveEnd: getEffectiveEndMin(trace, isToday, nowMin)
    }))
    .sort((a, b) => a.trace.startMin - b.trace.startMin || b.effectiveEnd - a.effectiveEnd)

  const positioned: PositionedTrace[] = []
  let cluster: typeof sorted = []
  let clusterEnd = -1

  const flushCluster = (): void => {
    if (cluster.length === 0) return
    const colEnds: number[] = []
    const assigned: { item: (typeof sorted)[number]; col: number }[] = []

    for (const item of cluster) {
      let col = colEnds.findIndex((end) => end <= item.trace.startMin)
      if (col === -1) {
        col = colEnds.length
        colEnds.push(item.effectiveEnd)
      } else {
        colEnds[col] = item.effectiveEnd
      }
      assigned.push({ item, col })
    }

    const totalCols = Math.max(1, colEnds.length)
    for (const a of assigned) {
      positioned.push({
        trace: a.item.trace,
        effectiveEnd: a.item.effectiveEnd,
        col: a.col,
        totalCols
      })
    }
    cluster = []
    clusterEnd = -1
  }

  for (const item of sorted) {
    if (cluster.length === 0 || item.trace.startMin < clusterEnd) {
      cluster.push(item)
      clusterEnd = Math.max(clusterEnd, item.effectiveEnd)
    } else {
      flushCluster()
      cluster.push(item)
      clusterEnd = item.effectiveEnd
    }
  }
  flushCluster()
  return positioned
}

function findFillableGaps(traces: TraceEntry[], isToday: boolean, nowMin: number): GapInterval[] {
  const intervals = traces
    .map((t) => ({
      start: t.startMin,
      end: getEffectiveEndMin(t, isToday, nowMin)
    }))
    .sort((a, b) => a.start - b.start)

  // Merge overlapping intervals
  const merged: { start: number; end: number }[] = []
  for (const iv of intervals) {
    if (merged.length === 0 || iv.start > merged[merged.length - 1].end) {
      merged.push({ ...iv })
    } else {
      merged[merged.length - 1].end = Math.max(merged[merged.length - 1].end, iv.end)
    }
  }

  const gaps: GapInterval[] = []
  const dayCap = isToday ? Math.min(1440, Math.max(nowMin, 540)) : 1380

  // Between existing traces (minimum 30m)
  for (let i = 0; i < merged.length - 1; i++) {
    const gStart = merged[i].end
    const gEnd = merged[i + 1].start
    if (gEnd - gStart >= 30 && gStart >= 360) {
      gaps.push({ startMin: gStart, endMin: gEnd })
    }
  }

  // Gap from last trace up to now (on today) if >= 30m
  if (merged.length > 0 && isToday) {
    const lastEnd = merged[merged.length - 1].end
    const snappedNow = snapMinute(nowMin, 15)
    if (snappedNow - lastEnd >= 30 && lastEnd >= 360 && snappedNow <= dayCap) {
      gaps.push({ startMin: lastEnd, endMin: snappedNow })
    }
  }

  return gaps
}

function magneticEdgeSnap(
  minute: number,
  neighbors: TraceEntry[],
  excludeId: string | null,
  step: number,
  fineSnap: boolean
): number {
  if (!fineSnap) {
    for (const t of neighbors) {
      if (t.id === excludeId) continue
      if (Math.abs(minute - t.startMin) <= 8) return t.startMin
      if (Math.abs(minute - t.endMin) <= 8) return t.endMin
    }
  }
  return snapMinute(minute, fineSnap ? 5 : step)
}

type DragState =
  | {
      kind: 'create-trace' | 'create-plan'
      date: string
      anchorMin: number
      currentMin: number
    }
  | {
      kind: 'move' | 'duplicate'
      date: string
      traceId: string
      origStart: number
      origEnd: number
      grabOffsetMin: number
      previewStart: number
      previewEnd: number
      moved: boolean
    }
  | {
      kind: 'resize-top' | 'resize-bottom'
      date: string
      traceId: string
      origStart: number
      origEnd: number
      previewStart: number
      previewEnd: number
    }

interface ContextMenuState {
  x: number
  y: number
  date: string
  trace?: TraceEntry
  plan?: PlanBlock
}

export function Timeline24h() {
  const {
    day,
    companionDay,
    todayKey,
    selectedDate,
    selectDate,
    categories,
    settings,
    saveSettings,
    calendarEvents,
    selectedTraceId,
    selectTrace,
    addTimelineTrace,
    updateTrace,
    duplicateTrace,
    deleteTrace,
    addPlanBlock,
    deletePlanBlock,
    promotePlanToActual,
    promoteIcsToActual
  } = useDaymarkStore()

  const scrollRef = useRef<HTMLDivElement>(null)
  const columnsWrapRef = useRef<HTMLDivElement>(null)
  const colRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const [nowMin, setNowMin] = useState(() => getNowMinutes())
  const [drag, setDrag] = useState<DragState | null>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null)
  const [inlineEdit, setInlineEdit] = useState<{ date: string; traceId: string; value: string } | null>(null)
  const [leftRatio, setLeftRatio] = useState<number>(() => settings.twoDayLeftRatio ?? 0.4)
  const [resizingCols, setResizingCols] = useState(false)
  const didInitialScrollRef = useRef(false)

  useEffect(() => {
    setLeftRatio(settings.twoDayLeftRatio ?? 0.4)
  }, [settings.twoDayLeftRatio])

  // Smooth horizontal drag splitter between Yesterday (40%) and Today (60%)
  useEffect(() => {
    if (!resizingCols) return
    let latestRatio = leftRatio

    const onMove = (e: PointerEvent) => {
      const rect = columnsWrapRef.current?.getBoundingClientRect()
      if (!rect || rect.width <= 0) return
      const next = Math.max(0.24, Math.min(0.68, (e.clientX - rect.left) / rect.width))
      latestRatio = Number(next.toFixed(3))
      setLeftRatio(latestRatio)
    }

    const onUp = () => {
      setResizingCols(false)
      void saveSettings({ ...settings, twoDayLeftRatio: latestRatio })
    }

    document.body.style.cursor = 'col-resize'
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      document.body.style.cursor = ''
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [resizingCols])

  const hourHeight = DENSITY_PX[settings.timelineDensity] || 60
  const totalHeight = hourHeight * 24
  const isDark = settings.theme === 'obsidian'
  const showPlan = Boolean(settings.showPlanTrack)
  const twoDayMode = (settings.todayColumns ?? 2) === 2

  const catMap = useMemo(() => new Map<string, Category>(categories.map((c) => [c.id, c])), [categories])

  const columns = useMemo<{ date: string; record: DayRecord }[]>(() => {
    const fallback = (d: string): DayRecord => ({
      schemaVersion: 1,
      date: d,
      headline: '',
      reflection: '',
      updatedAt: '',
      traces: [],
      plans: []
    })
    const primary = day || fallback(selectedDate)
    if (!twoDayMode) {
      return [{ date: selectedDate, record: primary }]
    }
    const prevDate = addDays(selectedDate, -1)
    const secondary = companionDay?.date === prevDate ? companionDay : fallback(prevDate)
    return [
      { date: prevDate, record: secondary },
      { date: selectedDate, record: primary }
    ]
  }, [twoDayMode, selectedDate, day, companionDay])

  useEffect(() => {
    const id = setInterval(() => setNowMin(getNowMinutes()), 15000)
    return () => clearInterval(id)
  }, [])

  // Dismiss context menu on outside click or ESC
  useEffect(() => {
    if (!contextMenu) return
    const close = () => setContextMenu(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [contextMenu])

  // Gentle auto-scroll on first mount
  useEffect(() => {
    if (!scrollRef.current || didInitialScrollRef.current) return
    const isViewingToday = columns.some((c) => c.date === todayKey)
    const targetHour = isViewingToday ? Math.max(0, Math.floor(nowMin / 60) - 2.5) : 7.5
    scrollRef.current.scrollTop = targetHour * hourHeight
    didInitialScrollRef.current = true
  }, [hourHeight, columns, todayKey, nowMin])

  const yToRawMinutes = (date: string, clientY: number): number => {
    const rect = colRefs.current[date]?.getBoundingClientRect()
    if (!rect) return 0
    const relY = Math.max(0, Math.min(totalHeight, clientY - rect.top))
    return (relY / totalHeight) * 1440
  }

  // Global pointer tracking during drag / resize
  useEffect(() => {
    if (!drag) return

    const targetCol = columns.find((c) => c.date === drag.date)
    const neighbors = targetCol?.record.traces || []

    const onPointerMove = (e: PointerEvent) => {
      const rawMin = yToRawMinutes(drag.date, e.clientY)
      const excludeId = 'traceId' in drag ? drag.traceId : null
      const snapped = magneticEdgeSnap(rawMin, neighbors, excludeId, settings.snapMinutes, e.shiftKey)

      setDrag((prev) => {
        if (!prev) return null
        if (prev.kind === 'create-trace' || prev.kind === 'create-plan') {
          return { ...prev, currentMin: snapped }
        }
        if (prev.kind === 'move' || prev.kind === 'duplicate') {
          const dur = prev.origEnd - prev.origStart
          const candStart = magneticEdgeSnap(
            rawMin - prev.grabOffsetMin,
            neighbors,
            prev.traceId,
            settings.snapMinutes,
            e.shiftKey
          )
          const clampedStart = clampMinute(candStart, 1440 - dur)
          return {
            ...prev,
            kind: e.altKey ? 'duplicate' : 'move',
            previewStart: clampedStart,
            previewEnd: clampedStart + dur,
            moved: prev.moved || Math.abs(clampedStart - prev.origStart) >= 5
          }
        }
        if (prev.kind === 'resize-top') {
          const nextStart = clampMinute(Math.min(snapped, prev.origEnd - 10), prev.origEnd - 10)
          return { ...prev, previewStart: nextStart }
        }
        if (prev.kind === 'resize-bottom') {
          const nextEnd = clampMinute(Math.max(snapped, prev.origStart + 10), 1440)
          return { ...prev, previewEnd: nextEnd }
        }
        return prev
      })
    }

    const onPointerUp = () => {
      const finished = drag
      setDrag(null)
      if (!finished) return

      if (finished.kind === 'create-trace') {
        const start = Math.min(finished.anchorMin, finished.currentMin)
        const end = Math.max(finished.anchorMin, finished.currentMin)
        const finalEnd = end - start >= 10 ? end : clampMinute(start + 30, 1440)
        void addTimelineTrace(start, finalEnd, undefined, finished.date)
      } else if (finished.kind === 'create-plan') {
        const start = Math.min(finished.anchorMin, finished.currentMin)
        const end = Math.max(finished.anchorMin, finished.currentMin)
        const finalEnd = end - start >= 10 ? end : clampMinute(start + 45, 1440)
        void addPlanBlock(start, finalEnd, undefined, finished.date)
      } else if (finished.kind === 'duplicate' && finished.moved) {
        void duplicateTrace(finished.traceId, finished.previewStart, finished.date)
      } else if (finished.kind === 'move' && finished.moved) {
        void updateTrace(
          finished.traceId,
          { startMin: finished.previewStart, endMin: finished.previewEnd, isOngoing: false },
          true,
          finished.date
        )
      } else if (finished.kind === 'resize-top' && finished.previewStart !== finished.origStart) {
        void updateTrace(finished.traceId, { startMin: finished.previewStart }, true, finished.date)
      } else if (finished.kind === 'resize-bottom' && finished.previewEnd !== finished.origEnd) {
        void updateTrace(
          finished.traceId,
          { endMin: finished.previewEnd, isOngoing: false },
          true,
          finished.date
        )
      }
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [drag, columns, settings.snapMinutes, totalHeight])

  const minToPx = (m: number): number => (m / 1440) * totalHeight

  const commitInlineEdit = () => {
    if (!inlineEdit) return
    const clean = inlineEdit.value.trim() || 'Untitled trace'
    void updateTrace(inlineEdit.traceId, { title: clean }, true, inlineEdit.date)
    setInlineEdit(null)
  }

  const leftPct = twoDayMode ? leftRatio * 100 : 100
  const rightPct = twoDayMode ? (1 - leftRatio) * 100 : 0

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 relative">
      {/* Sticky Day Column Headers in 2-Day Mode (mirrored 4:6 resizable split) */}
      {(twoDayMode || showPlan) && (
        <div
          className="shrink-0 pl-[70px] pr-5 py-2 border-b flex items-stretch"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-canvas)'
          }}
        >
          {columns.map(({ date, record }, colIndex) => {
            const isToday = date === todayKey
            const isFocused = date === selectedDate
            const totalMin = record.traces.reduce(
              (acc, t) => acc + Math.max(0, getEffectiveEndMin(t, isToday, nowMin) - t.startMin),
              0
            )
            const widthStyle = twoDayMode
              ? { width: `calc(${colIndex === 0 ? leftPct : rightPct}% - 5px)` }
              : { width: '100%' }

            return (
              <div key={date} className="contents">
                {colIndex === 1 && (
                  <div
                    onPointerDown={(e) => {
                      e.preventDefault()
                      setResizingCols(true)
                    }}
                    onDoubleClick={() => {
                      setLeftRatio(0.4)
                      void saveSettings({ ...settings, twoDayLeftRatio: 0.4 })
                    }}
                    title="Drag to resize columns · Double-click to reset 4:6 ratio"
                    className="w-[10px] shrink-0 cursor-col-resize flex items-center justify-center group"
                  >
                    <div
                      className="w-[2px] h-5 rounded-full transition-colors"
                      style={{
                        backgroundColor: resizingCols ? 'var(--accent-meridian)' : 'var(--border-hairline)'
                      }}
                    />
                  </div>
                )}

                <div className="space-y-1 shrink-0 min-w-0" style={widthStyle}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isFocused) void selectDate(date)
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl border transition-colors cursor-pointer text-left"
                    style={{
                      backgroundColor: isFocused ? 'var(--bg-surface)' : 'transparent',
                      borderColor: isFocused ? 'var(--border-strong)' : 'transparent'
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="text-[11px] uppercase tracking-[0.08em] font-medium shrink-0"
                        style={{ color: isToday ? 'var(--accent-meridian)' : 'var(--ink-tertiary)' }}
                      >
                        {isToday ? 'Today' : formatWeekdayShort(date)}
                      </span>
                      <span className="font-serif-editorial text-[17px] text-[var(--ink-primary)] truncate">
                        {formatShortDate(date)}
                      </span>
                    </div>
                    <span className="font-mono-horology text-[11px] text-[var(--ink-secondary)] shrink-0 ml-1.5">
                      {totalMin > 0 ? formatDuration(totalMin) : 'Quiet'}
                    </span>
                  </button>

                  {showPlan && (
                    <div className="grid grid-cols-[36%_64%] px-2 text-[10px] font-mono-horology uppercase tracking-[0.08em] text-[var(--ink-tertiary)]">
                      <span>Plan</span>
                      <span className="pl-2">Actual Trace</span>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Scrollable 24-Hour Rail */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto relative px-5 pb-12 pt-3">
        <div className="relative flex" style={{ height: totalHeight }}>
          {/* Shared Left Horological Time Ruler */}
          <div className="w-[50px] shrink-0 relative select-none pr-3">
            {Array.from({ length: 25 }, (_, hour) => (
              <div
                key={hour}
                className="absolute right-3 -translate-y-1/2 font-mono-horology text-[10.5px] text-[var(--ink-tertiary)]"
                style={{ top: hour * hourHeight }}
              >
                {`${String(hour).padStart(2, '0')}:00`}
              </div>
            ))}

            {columns.some((c) => c.date === todayKey) && (
              <div
                className="absolute right-2 -translate-y-1/2 px-1.5 py-0.5 rounded font-mono-horology text-[10px] font-medium z-20"
                style={{
                  top: minToPx(nowMin),
                  backgroundColor: 'var(--accent-meridian)',
                  color: '#FFFFFF'
                }}
              >
                {formatMin(nowMin)}
              </div>
            )}
          </div>

          {/* 1 or 2 Side-by-Side Resizable Interactive Day Columns (Default 4:6) */}
          <div ref={columnsWrapRef} className="flex-1 flex min-w-0">
            {columns.map(({ date, record }, colIndex) => {
              const isToday = date === todayKey
              const isFocused = date === selectedDate
              const positioned = layoutTraces(record.traces, isToday, nowMin)
              const gaps = findFillableGaps(record.traces, isToday, nowMin)
              const plans = record.plans || []
              const dayIcsEvents: CalendarOverlayEvent[] = calendarEvents.filter((e) => e.date === date)

              const startLaneCreate = (
                e: React.PointerEvent<HTMLDivElement>,
                kind: 'create-trace' | 'create-plan'
              ) => {
                if (e.button !== 0) return
                if ((e.target as HTMLElement).closest('[data-block="true"]')) return
                const rawMin = yToRawMinutes(date, e.clientY)
                const startMin = magneticEdgeSnap(rawMin, record.traces, null, settings.snapMinutes, e.shiftKey)
                setDrag({
                  kind,
                  date,
                  anchorMin: startMin,
                  currentMin: clampMinute(startMin + 30, 1440)
                })
              }

              const colWidthStyle = twoDayMode
                ? { width: `calc(${colIndex === 0 ? leftPct : rightPct}% - 5px)` }
                : { width: '100%' }

              return (
                <div key={date} className="contents">
                  {colIndex === 1 && (
                    <div
                      onPointerDown={(e) => {
                        e.preventDefault()
                        setResizingCols(true)
                      }}
                      onDoubleClick={() => {
                        setLeftRatio(0.4)
                        void saveSettings({ ...settings, twoDayLeftRatio: 0.4 })
                      }}
                      title="Drag to resize Yesterday / Today split · Double-click to reset 4:6"
                      className="w-[10px] shrink-0 cursor-col-resize flex items-center justify-center group"
                    >
                      <div
                        className="w-[2px] h-full rounded-full transition-colors group-hover:bg-[var(--accent-meridian)]"
                        style={{
                          backgroundColor: resizingCols ? 'var(--accent-meridian)' : 'transparent'
                        }}
                      />
                    </div>
                  )}

                  <div
                    ref={(el) => {
                      colRefs.current[date] = el
                    }}
                    className="relative rounded-xl border flex overflow-hidden shrink-0 min-w-0"
                    style={{
                      ...colWidthStyle,
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: isFocused && twoDayMode ? 'var(--border-strong)' : 'var(--border-hairline)'
                    }}
                  >
                  {/* Hour & Half-Hour Horizontal Hairlines across full column */}
                  {Array.from({ length: 24 }, (_, hour) => (
                    <div
                      key={hour}
                      className="absolute left-0 right-0 pointer-events-none"
                      style={{ top: hour * hourHeight, height: hourHeight }}
                    >
                      {hour > 0 && (
                        <div className="w-full h-px" style={{ backgroundColor: 'var(--border-hairline)' }} />
                      )}
                      <div
                        className="w-full border-t border-dashed opacity-40"
                        style={{
                          marginTop: hourHeight / 2,
                          borderColor: 'var(--border-hairline)'
                        }}
                      />
                    </div>
                  ))}

                  {/* Living Meridian Current-Time Line (only on Today's column) */}
                  {isToday && (
                    <div
                      className="absolute left-0 right-0 z-[12] pointer-events-none flex items-center"
                      style={{ top: minToPx(nowMin) }}
                    >
                      <div
                        className="w-2 h-2 -ml-1 rounded-full animate-pulse-gentle"
                        style={{ backgroundColor: 'var(--accent-meridian)' }}
                      />
                      <div
                        className="flex-1 h-[1.5px]"
                        style={{ backgroundColor: 'var(--accent-meridian)', opacity: 0.72 }}
                      />
                    </div>
                  )}

                  {/* OPTIONAL LEFT PLAN LANE (36% width when showPlanTrack is ON) */}
                  {showPlan && (
                    <div
                      onPointerDown={(e) => startLaneCreate(e, 'create-plan')}
                      className="w-[36%] relative border-r cursor-crosshair"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: isDark ? 'rgba(255,255,255,0.015)' : 'rgba(25,24,22,0.015)'
                      }}
                    >
                      {drag?.kind === 'create-plan' && drag.date === date && (
                        <div
                          className="absolute left-1.5 right-1.5 rounded-lg border border-dashed z-30 pointer-events-none px-2 py-1 text-[10.5px]"
                          style={{
                            top: minToPx(Math.min(drag.anchorMin, drag.currentMin)),
                            height: Math.max(22, minToPx(Math.abs(drag.currentMin - drag.anchorMin))),
                            backgroundColor: 'var(--accent-meridian-soft)',
                            borderColor: 'var(--accent-meridian)'
                          }}
                        >
                          Plan · {formatMin(Math.min(drag.anchorMin, drag.currentMin))}
                        </div>
                      )}

                      {plans.map((plan) => {
                        const cat = catMap.get(plan.categoryId) || categories[0]
                        const color = cat?.color || '#4F6D8A'
                        const top = minToPx(plan.startMin)
                        const height = Math.max(22, minToPx(plan.endMin - plan.startMin))
                        return (
                          <div
                            key={plan.id}
                            data-block="true"
                            onContextMenu={(e) => {
                              e.preventDefault()
                              setContextMenu({ x: e.clientX, y: e.clientY, date, plan })
                            }}
                            className="absolute left-1.5 right-1.5 rounded-lg border border-dashed px-2 py-1 group overflow-hidden transition-opacity"
                            style={{
                              top: top + 1,
                              height: height - 2,
                              borderColor: hexToRgba(color, 0.55),
                              backgroundColor: hexToRgba(color, isDark ? 0.13 : 0.08),
                              opacity: plan.completed ? 0.48 : 0.95,
                              zIndex: 11
                            }}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <span
                                className={`text-[11px] font-medium leading-tight truncate ${
                                  plan.completed ? 'line-through text-[var(--ink-tertiary)]' : 'text-[var(--ink-primary)]'
                                }`}
                              >
                                {plan.title}
                              </span>
                              {!plan.completed && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    void promotePlanToActual(plan.id, date)
                                  }}
                                  className="opacity-0 group-hover:opacity-100 shrink-0 w-4 h-4 rounded flex items-center justify-center bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:text-[var(--accent-meridian)] transition-opacity cursor-pointer"
                                  title="Promote planned block to Actual Trace"
                                >
                                  <ArrowRight size={10} />
                                </button>
                              )}
                            </div>
                            {height >= 34 && (
                              <div className="font-mono-horology text-[9.5px] text-[var(--ink-tertiary)] mt-0.5">
                                {formatMin(plan.startMin)}–{formatMin(plan.endMin)}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* MAIN ACTUAL TRACE LANE */}
                  <div
                    onPointerDown={(e) => startLaneCreate(e, 'create-trace')}
                    className="flex-1 relative cursor-crosshair"
                  >
                    {/* Subtle .ics External Calendar Reference Strips */}
                    {dayIcsEvents.map((ev) => {
                      const top = minToPx(ev.startMin)
                      const height = Math.max(20, minToPx(ev.endMin - ev.startMin))
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          data-block="true"
                          onClick={(e) => {
                            e.stopPropagation()
                            void promoteIcsToActual(ev)
                          }}
                          className="absolute right-1.5 left-1.5 rounded-lg border border-dotted px-2.5 py-1 text-left transition-opacity hover:opacity-100 opacity-60 cursor-pointer flex items-center justify-between gap-2"
                          style={{
                            top: top + 1,
                            height: height - 2,
                            borderColor: 'var(--border-strong)',
                            backgroundColor: 'var(--bg-subtle)',
                            zIndex: 5
                          }}
                          title={`Calendar event: ${ev.title} (${formatMin(ev.startMin)}–${formatMin(ev.endMin)}) — click to log as actual trace`}
                        >
                          <span className="flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)] truncate">
                            <Calendar size={10.5} className="shrink-0" />
                            <span className="truncate">{ev.title}</span>
                          </span>
                          <span className="font-mono-horology text-[9.5px] text-[var(--ink-tertiary)] shrink-0">
                            + Log
                          </span>
                        </button>
                      )
                    })}

                    {/* Hover Gap Quick-Fill Ghosts */}
                    {!drag &&
                      gaps.map((g) => {
                        const top = minToPx(g.startMin)
                        const height = minToPx(g.endMin - g.startMin)
                        if (height < 24) return null
                        return (
                          <button
                            key={`${g.startMin}-${g.endMin}`}
                            type="button"
                            data-block="true"
                            onClick={(e) => {
                              e.stopPropagation()
                              void addTimelineTrace(g.startMin, g.endMin, undefined, date)
                            }}
                            className="absolute left-2 right-2 rounded-lg border border-dashed opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 text-[11px] cursor-pointer"
                            style={{
                              top: top + 3,
                              height: height - 6,
                              borderColor: 'var(--border-strong)',
                              backgroundColor: 'var(--bg-subtle)',
                              color: 'var(--ink-secondary)',
                              zIndex: 6
                            }}
                          >
                            <Plus size={12} />
                            <span>Mark gap · {formatDuration(g.endMin - g.startMin)}</span>
                          </button>
                        )
                      })}

                    {/* Drag-to-Create Trace Preview */}
                    {drag?.kind === 'create-trace' && drag.date === date && (
                      <div
                        className="absolute left-1.5 right-1.5 rounded-lg border border-dashed z-30 pointer-events-none px-2.5 py-1 flex items-start justify-between"
                        style={{
                          top: minToPx(Math.min(drag.anchorMin, drag.currentMin)),
                          height: Math.max(24, minToPx(Math.abs(drag.currentMin - drag.anchorMin))),
                          backgroundColor: 'var(--accent-meridian-soft)',
                          borderColor: 'var(--accent-meridian)'
                        }}
                      >
                        <span className="text-xs font-medium text-[var(--ink-primary)]">New trace</span>
                        <span className="font-mono-horology text-[10.5px] text-[var(--accent-meridian)]">
                          {formatMin(Math.min(drag.anchorMin, drag.currentMin))}–
                          {formatMin(Math.max(drag.anchorMin, drag.currentMin))}
                        </span>
                      </div>
                    )}

                    {/* Rendered Actual Trace Blocks */}
                    {positioned.map(({ trace, effectiveEnd, col, totalCols }) => {
                      const cat = catMap.get(trace.categoryId) || categories[0]
                      const sub = cat?.subCategories.find((s) => s.id === trace.subCategoryId)
                      const color = cat?.color || '#4F6D8A'
                      const isSelected = selectedTraceId === trace.id && selectedDate === date
                      const activeDrag =
                        drag &&
                        'traceId' in drag &&
                        drag.date === date &&
                        drag.traceId === trace.id
                          ? drag
                          : null

                      const displayStart =
                        activeDrag && activeDrag.kind !== 'duplicate' ? activeDrag.previewStart : trace.startMin
                      const displayEnd =
                        activeDrag && activeDrag.kind !== 'duplicate' ? activeDrag.previewEnd : effectiveEnd

                      const top = minToPx(displayStart)
                      const height = Math.max(22, minToPx(displayEnd - displayStart))
                      const cardHeight = height - 2
                      const durationMin = Math.max(5, displayEnd - displayStart)
                      const widthPct = 100 / totalCols
                      const leftPct = col * widthPct
                      const compactCard = cardHeight < 36
                      const trimmedNote = trace.note?.trim() || ''
                      // Dynamic multi-line Field Notes budget anchored near bottom of card:
                      // Reserve ~43px for top/bottom padding, title row, footer meta row & subtle gap.
                      const noteMaxLines =
                        !compactCard && trimmedNote
                          ? Math.min(14, Math.max(0, Math.floor((cardHeight - 42) / 15)))
                          : 0
                      const isInlineEditing =
                        inlineEdit?.date === date && inlineEdit?.traceId === trace.id

                      return (
                        <div
                          key={trace.id}
                          data-block="true"
                          onPointerDown={(e) => {
                            if (e.button !== 0 || isInlineEditing) return
                            e.stopPropagation()
                            selectTrace(trace.id, date)
                            const clickMin = yToRawMinutes(date, e.clientY)
                            setDrag({
                              kind: e.altKey ? 'duplicate' : 'move',
                              date,
                              traceId: trace.id,
                              origStart: trace.startMin,
                              origEnd: effectiveEnd,
                              grabOffsetMin: clickMin - trace.startMin,
                              previewStart: trace.startMin,
                              previewEnd: effectiveEnd,
                              moved: false
                            })
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation()
                            setInlineEdit({ date, traceId: trace.id, value: trace.title })
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            selectTrace(trace.id, date)
                            setContextMenu({ x: e.clientX, y: e.clientY, date, trace })
                          }}
                          className="absolute rounded-lg overflow-hidden transition-shadow group cursor-grab active:cursor-grabbing"
                          style={{
                            top: top + 1,
                            height: height - 2,
                            left: `calc(${leftPct}% + 5px)`,
                            width: `calc(${widthPct}% - 10px)`,
                            backgroundColor: hexToRgba(
                              color,
                              isDark ? (isSelected ? 0.34 : 0.25) : isSelected ? 0.18 : 0.12
                            ),
                            border: `1px solid ${isSelected ? color : hexToRgba(color, isDark ? 0.44 : 0.26)}`,
                            boxShadow: isSelected
                              ? `0 0 0 1px ${hexToRgba(color, 0.35)}, var(--shadow-subtle)`
                              : 'none',
                            zIndex: isSelected ? 16 : 10
                          }}
                        >
                          <div
                            className="absolute left-0 top-0 bottom-0 w-[3.5px]"
                            style={{ backgroundColor: color }}
                          />

                          {/* Top Resize Handle */}
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation()
                              selectTrace(trace.id, date)
                              setDrag({
                                kind: 'resize-top',
                                date,
                                traceId: trace.id,
                                origStart: trace.startMin,
                                origEnd: effectiveEnd,
                                previewStart: trace.startMin,
                                previewEnd: effectiveEnd
                              })
                            }}
                            className="absolute top-0 left-0 right-0 h-2 cursor-ns-resize z-20"
                          />

                          {/* Block Content */}
                          <div
                            className={`pl-3 pr-2.5 h-full flex ${
                              compactCard
                                ? 'flex-row items-center justify-between gap-1.5'
                                : 'flex-col py-1'
                            }`}
                          >
                            {/* Top Row: Category Icon + Title */}
                            <div className="flex items-center gap-1.5 min-w-0 shrink-0 leading-[16px]">
                              {trace.isOngoing && isToday ? (
                                <span
                                  className="w-1.5 h-1.5 rounded-full animate-pulse-gentle shrink-0"
                                  style={{ backgroundColor: 'var(--accent-meridian)' }}
                                />
                              ) : (
                                <CategoryIcon
                                  name={cat?.icon || 'Compass'}
                                  size={11.5}
                                  style={{ color }}
                                  className="shrink-0 opacity-90"
                                />
                              )}

                              {isInlineEditing ? (
                                <input
                                  value={inlineEdit.value}
                                  onChange={(e) =>
                                    setInlineEdit({ ...inlineEdit, value: e.target.value })
                                  }
                                  onBlur={commitInlineEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitInlineEdit()
                                    if (e.key === 'Escape') setInlineEdit(null)
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                  autoFocus
                                  className="flex-1 min-w-0 bg-[var(--bg-surface)] px-1.5 py-0.5 rounded text-[12px] font-medium outline-none selectable border border-[var(--border-strong)]"
                                />
                              ) : (
                                <span className="text-[12px] font-medium truncate text-[var(--ink-primary)]">
                                  {trace.title}
                                </span>
                              )}

                              {trace.attachments.length > 0 && !isInlineEditing && (
                                <Camera size={10.5} className="shrink-0 text-[var(--ink-secondary)] opacity-75" />
                              )}
                            </div>

                            {/* Bottom-Anchored Stack: Adaptive Multi-Line Field Notes + Footer Metadata */}
                            {compactCard ? (
                              <span className="font-mono-horology text-[10px] text-[var(--ink-secondary)] shrink-0">
                                {formatDuration(durationMin)}
                              </span>
                            ) : (
                              <div className="mt-auto pt-0.5 flex flex-col gap-0.5 min-h-0">
                                {noteMaxLines > 0 && (
                                  <p
                                    className="text-[11px] leading-[15px] text-[var(--ink-primary)]/78 whitespace-pre-line break-words overflow-hidden"
                                    style={{
                                      display: '-webkit-box',
                                      WebkitBoxOrient: 'vertical',
                                      WebkitLineClamp: noteMaxLines
                                    }}
                                  >
                                    {trimmedNote}
                                  </p>
                                )}

                                <div className="flex items-center justify-between gap-2 shrink-0 leading-[13px]">
                                  <span className="text-[10px] text-[var(--ink-secondary)] truncate">
                                    {cat?.name}
                                    {sub ? ` · ${sub.name}` : ''}
                                    {noteMaxLines === 0 && trimmedNote ? ` · ${trimmedNote}` : ''}
                                  </span>
                                  <span className="font-mono-horology text-[10px] text-[var(--ink-secondary)] shrink-0">
                                    {`${formatMin(displayStart)}–${formatMin(displayEnd)} · ${formatDuration(durationMin)}`}
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Bottom Resize Handle */}
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation()
                              selectTrace(trace.id, date)
                              setDrag({
                                kind: 'resize-bottom',
                                date,
                                traceId: trace.id,
                                origStart: trace.startMin,
                                origEnd: effectiveEnd,
                                previewStart: trace.startMin,
                                previewEnd: effectiveEnd
                              })
                            }}
                            className="absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize z-20"
                          />
                        </div>
                      )
                    })}

                    {/* Duplicate Ghost Preview (Alt+Drag) */}
                    {drag?.kind === 'duplicate' && drag.date === date && drag.moved && (
                      <div
                        className="absolute left-1.5 right-1.5 rounded-lg border border-dashed z-30 pointer-events-none px-2.5 py-1 flex items-center justify-between"
                        style={{
                          top: minToPx(drag.previewStart),
                          height: Math.max(24, minToPx(drag.previewEnd - drag.previewStart)),
                          backgroundColor: 'var(--accent-meridian-soft)',
                          borderColor: 'var(--accent-meridian)'
                        }}
                      >
                        <span className="flex items-center gap-1 text-[11px] font-medium text-[var(--ink-primary)]">
                          <Copy size={11} /> Duplicate
                        </span>
                        <span className="font-mono-horology text-[10.5px] text-[var(--accent-meridian)]">
                          {formatMin(drag.previewStart)}–{formatMin(drag.previewEnd)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Crisp Right-Click Context Menu */}
      {contextMenu && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed z-50 w-60 rounded-xl border p-1.5 text-xs space-y-0.5"
          style={{
            left: Math.min(window.innerWidth - 252, contextMenu.x),
            top: Math.min(window.innerHeight - 360, contextMenu.y),
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-float)'
          }}
        >
          {contextMenu.trace && (() => {
            const activeCtxCat = catMap.get(contextMenu.trace.categoryId) || categories[0]
            return (
              <>
                <div className="px-2 py-1 text-[10px] font-mono-horology uppercase tracking-[0.08em] text-[var(--ink-tertiary)]">
                  Category
                </div>
                <div className="grid grid-cols-2 gap-1 px-1 pb-1.5 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                  {categories.map((c) => {
                    const active = contextMenu.trace?.categoryId === c.id
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          const updatedTrace: TraceEntry = {
                            ...contextMenu.trace!,
                            categoryId: c.id,
                            subCategoryId: null
                          }
                          void updateTrace(
                            contextMenu.trace!.id,
                            { categoryId: c.id, subCategoryId: null },
                            true,
                            contextMenu.date
                          )
                          setContextMenu({ ...contextMenu, trace: updatedTrace })
                        }}
                        className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] hover:bg-[var(--bg-subtle)] cursor-pointer truncate"
                        style={{ color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)' }}
                      >
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                        <span className="truncate">{c.name}</span>
                        {active && <Check size={10} className="ml-auto shrink-0" />}
                      </button>
                    )
                  })}
                </div>

                {/* Granular Sub-Category Quick Switcher */}
                {activeCtxCat && activeCtxCat.subCategories.length > 0 && (
                  <div className="px-1 py-1.5 border-b space-y-1" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div className="px-1 text-[10px] font-mono-horology uppercase tracking-[0.08em] text-[var(--ink-tertiary)]">
                      Sub-Category · {activeCtxCat.name}
                    </div>
                    <div className="flex flex-wrap gap-1 px-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          void updateTrace(
                            contextMenu.trace!.id,
                            { subCategoryId: null },
                            true,
                            contextMenu.date
                          )
                          setContextMenu(null)
                        }}
                        className="px-2 py-0.5 rounded-md text-[10.5px] border transition-colors cursor-pointer"
                        style={{
                          backgroundColor: !contextMenu.trace.subCategoryId ? 'var(--ink-primary)' : 'transparent',
                          borderColor: !contextMenu.trace.subCategoryId ? 'var(--ink-primary)' : 'var(--border-hairline)',
                          color: !contextMenu.trace.subCategoryId ? 'var(--bg-surface)' : 'var(--ink-secondary)'
                        }}
                      >
                        General
                      </button>
                      {activeCtxCat.subCategories.map((sub) => {
                        const subActive = contextMenu.trace?.subCategoryId === sub.id
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              void updateTrace(
                                contextMenu.trace!.id,
                                { subCategoryId: sub.id },
                                true,
                                contextMenu.date
                              )
                              setContextMenu(null)
                            }}
                            className="px-2 py-0.5 rounded-md text-[10.5px] border transition-colors cursor-pointer"
                            style={{
                              backgroundColor: subActive ? hexToRgba(activeCtxCat.color, 0.2) : 'transparent',
                              borderColor: subActive ? activeCtxCat.color : 'var(--border-hairline)',
                              color: subActive ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                            }}
                          >
                            {sub.name}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setInlineEdit({
                      date: contextMenu.date,
                      traceId: contextMenu.trace!.id,
                      value: contextMenu.trace!.title
                    })
                    setContextMenu(null)
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] cursor-pointer"
                >
                  Rename Inline
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const t = contextMenu.trace!
                    void duplicateTrace(t.id, clampMinute(t.endMin, 1425), contextMenu.date)
                    setContextMenu(null)
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] cursor-pointer"
                >
                  <Copy size={12} />
                  <span>Duplicate Right After</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void deleteTrace(contextMenu.trace!.id, contextMenu.date)
                    setContextMenu(null)
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--accent-meridian-soft)] text-[var(--accent-meridian)] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Trash2 size={12} />
                    <span>Remove Trace</span>
                  </span>
                  <span className="font-mono-horology text-[10px] opacity-70">Del</span>
                </button>
              </>
            )
          })()}

          {contextMenu.plan && (
            <>
              <button
                type="button"
                onClick={() => {
                  void promotePlanToActual(contextMenu.plan!.id, contextMenu.date)
                  setContextMenu(null)
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] cursor-pointer"
              >
                <ArrowRight size={12} />
                <span>Promote to Actual Trace</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void deletePlanBlock(contextMenu.plan!.id, contextMenu.date)
                  setContextMenu(null)
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--accent-meridian-soft)] text-[var(--accent-meridian)] cursor-pointer"
              >
                <Trash2 size={12} />
                <span>Remove Plan Block</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
