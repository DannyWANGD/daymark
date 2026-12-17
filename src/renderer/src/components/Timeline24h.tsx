import { Calendar, Camera, Check, Copy, Play, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  clampMinute,
  formatDuration,
  formatMin,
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

  for (let i = 0; i < merged.length - 1; i++) {
    const gStart = merged[i].end
    const gEnd = merged[i + 1].start
    if (gEnd - gStart >= 30 && gStart >= 360) {
      gaps.push({ startMin: gStart, endMin: gEnd })
    }
  }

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
  neighbors: Array<{ id: string; startMin: number; endMin: number }>,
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
      anchorMin: number
      currentMin: number
    }
  | {
      kind: 'move' | 'duplicate'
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
      traceId: string
      origStart: number
      origEnd: number
      previewStart: number
      previewEnd: number
    }
  | {
      kind: 'move-plan'
      planId: string
      origStart: number
      origEnd: number
      grabOffsetMin: number
      previewStart: number
      previewEnd: number
      moved: boolean
    }
  | {
      kind: 'resize-plan-top' | 'resize-plan-bottom'
      planId: string
      origStart: number
      origEnd: number
      previewStart: number
      previewEnd: number
    }

interface ContextMenuState {
  x: number
  y: number
  trace?: TraceEntry
  plan?: PlanBlock
}

export function Timeline24h() {
  const {
    day,
    todayKey,
    selectedDate,
    categories,
    settings,
    saveSettings,
    calendarEvents,
    selectedTraceId,
    selectTrace,
    setRightPaneMode,
    addTimelineTrace,
    updateTrace,
    duplicateTrace,
    deleteTrace,
    addPlanBlock,
    updatePlanBlock,
    deletePlanBlock,
    startPlanBlockNow,
    promotePlanToActual,
    promoteIcsToActual
  } = useDaymarkStore()

  const scrollRef = useRef<HTMLDivElement>(null)
  const canvasWrapRef = useRef<HTMLDivElement>(null)
  const [nowMin, setNowMin] = useState(() => getNowMinutes())
  const [drag, setDrag] = useState<DragState | null>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null)
  const [inlineEdit, setInlineEdit] = useState<{
    kind: 'trace' | 'plan'
    id: string
    value: string
  } | null>(null)
  const [planRatio, setPlanRatio] = useState<number>(() => settings.planPaneRatio ?? 0.38)
  const [resizingPlan, setResizingPlan] = useState(false)
  const didInitialScrollRef = useRef(false)

  useEffect(() => {
    setPlanRatio(settings.planPaneRatio ?? 0.38)
  }, [settings.planPaneRatio])

  // Smooth horizontal splitter between Plan (left) and Actual (right)
  useEffect(() => {
    if (!resizingPlan) return
    let latestRatio = planRatio

    const onMove = (e: PointerEvent) => {
      const rect = canvasWrapRef.current?.getBoundingClientRect()
      if (!rect || rect.width <= 0) return
      const next = Math.max(0.24, Math.min(0.56, (e.clientX - rect.left) / rect.width))
      latestRatio = Number(next.toFixed(3))
      setPlanRatio(latestRatio)
    }

    const onUp = () => {
      setResizingPlan(false)
      void saveSettings({ ...settings, planPaneRatio: latestRatio })
    }

    document.body.style.cursor = 'col-resize'
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      document.body.style.cursor = ''
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [resizingPlan])

  const hourHeight = DENSITY_PX[settings.timelineDensity] || 60
  const totalHeight = hourHeight * 24
  const isDark = settings.theme === 'obsidian'
  const showPlan = settings.showPlanTrack !== false
  const isToday = selectedDate === todayKey

  const catMap = useMemo(() => new Map<string, Category>(categories.map((c) => [c.id, c])), [categories])

  const record: DayRecord = useMemo(
    () =>
      day || {
        schemaVersion: 1,
        date: selectedDate,
        headline: '',
        reflection: '',
        updatedAt: '',
        traces: [],
        plans: []
      },
    [day, selectedDate]
  )

  const plans = record.plans || []
  const pendingPlanCount = plans.filter((p) => !p.completed).length
  const positioned = useMemo(
    () => layoutTraces(record.traces, isToday, nowMin),
    [record.traces, isToday, nowMin]
  )
  const gaps = useMemo(
    () => findFillableGaps(record.traces, isToday, nowMin),
    [record.traces, isToday, nowMin]
  )
  const dayIcsEvents: CalendarOverlayEvent[] = useMemo(
    () => calendarEvents.filter((e) => e.date === selectedDate),
    [calendarEvents, selectedDate]
  )

  const actualTotalMin = record.traces.reduce(
    (acc, t) => acc + Math.max(0, getEffectiveEndMin(t, isToday, nowMin) - t.startMin),
    0
  )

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
    const targetHour = isToday ? Math.max(0, Math.floor(nowMin / 60) - 2.5) : 7.5
    scrollRef.current.scrollTop = targetHour * hourHeight
    didInitialScrollRef.current = true
  }, [hourHeight, isToday, nowMin])

  const yToRawMinutes = (clientY: number): number => {
    const rect = canvasWrapRef.current?.getBoundingClientRect()
    if (!rect) return 0
    const relY = Math.max(0, Math.min(totalHeight, clientY - rect.top))
    return (relY / totalHeight) * 1440
  }

  // Global pointer tracking during drag / resize (Actual traces & Plan blocks)
  useEffect(() => {
    if (!drag) return

    const isPlanDrag =
      drag.kind === 'create-plan' ||
      drag.kind === 'move-plan' ||
      drag.kind === 'resize-plan-top' ||
      drag.kind === 'resize-plan-bottom'
    const neighbors = isPlanDrag ? plans : record.traces

    const onPointerMove = (e: PointerEvent) => {
      const rawMin = yToRawMinutes(e.clientY)
      const excludeId =
        'traceId' in drag ? drag.traceId : 'planId' in drag ? drag.planId : null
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
        if (prev.kind === 'move-plan') {
          const dur = prev.origEnd - prev.origStart
          const candStart = magneticEdgeSnap(
            rawMin - prev.grabOffsetMin,
            neighbors,
            prev.planId,
            settings.snapMinutes,
            e.shiftKey
          )
          const clampedStart = clampMinute(candStart, 1440 - dur)
          return {
            ...prev,
            previewStart: clampedStart,
            previewEnd: clampedStart + dur,
            moved: prev.moved || Math.abs(clampedStart - prev.origStart) >= 5
          }
        }
        if (prev.kind === 'resize-top' || prev.kind === 'resize-plan-top') {
          const nextStart = clampMinute(Math.min(snapped, prev.origEnd - 10), prev.origEnd - 10)
          return { ...prev, previewStart: nextStart }
        }
        if (prev.kind === 'resize-bottom' || prev.kind === 'resize-plan-bottom') {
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
        void addTimelineTrace(start, finalEnd, undefined, selectedDate)
      } else if (finished.kind === 'create-plan') {
        const start = Math.min(finished.anchorMin, finished.currentMin)
        const end = Math.max(finished.anchorMin, finished.currentMin)
        const finalEnd = end - start >= 10 ? end : clampMinute(start + 45, 1440)
        void addPlanBlock(start, finalEnd, undefined, selectedDate)
      } else if (finished.kind === 'duplicate' && finished.moved) {
        void duplicateTrace(finished.traceId, finished.previewStart, selectedDate)
      } else if (finished.kind === 'move' && finished.moved) {
        void updateTrace(
          finished.traceId,
          { startMin: finished.previewStart, endMin: finished.previewEnd, isOngoing: false },
          true,
          selectedDate
        )
      } else if (finished.kind === 'resize-top' && finished.previewStart !== finished.origStart) {
        void updateTrace(finished.traceId, { startMin: finished.previewStart }, true, selectedDate)
      } else if (finished.kind === 'resize-bottom' && finished.previewEnd !== finished.origEnd) {
        void updateTrace(
          finished.traceId,
          { endMin: finished.previewEnd, isOngoing: false },
          true,
          selectedDate
        )
      } else if (finished.kind === 'move-plan' && finished.moved) {
        void updatePlanBlock(
          finished.planId,
          { startMin: finished.previewStart, endMin: finished.previewEnd },
          selectedDate
        )
      } else if (finished.kind === 'resize-plan-top' && finished.previewStart !== finished.origStart) {
        void updatePlanBlock(finished.planId, { startMin: finished.previewStart }, selectedDate)
      } else if (finished.kind === 'resize-plan-bottom' && finished.previewEnd !== finished.origEnd) {
        void updatePlanBlock(finished.planId, { endMin: finished.previewEnd }, selectedDate)
      }
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [drag, plans, record.traces, selectedDate, settings.snapMinutes, totalHeight])

  const minToPx = (m: number): number => (m / 1440) * totalHeight

  const commitInlineEdit = () => {
    if (!inlineEdit) return
    const clean = inlineEdit.value.trim() || (inlineEdit.kind === 'plan' ? 'Planned block' : 'Untitled trace')
    if (inlineEdit.kind === 'plan') {
      void updatePlanBlock(inlineEdit.id, { title: clean }, selectedDate)
    } else {
      void updateTrace(inlineEdit.id, { title: clean }, true, selectedDate)
    }
    setInlineEdit(null)
  }

  const startLaneCreate = (
    e: React.PointerEvent<HTMLDivElement>,
    kind: 'create-trace' | 'create-plan'
  ) => {
    if (e.button !== 0) return
    if ((e.target as HTMLElement).closest('[data-block="true"]')) return
    const rawMin = yToRawMinutes(e.clientY)
    const neighbors = kind === 'create-plan' ? plans : record.traces
    const startMin = magneticEdgeSnap(rawMin, neighbors, null, settings.snapMinutes, e.shiftKey)
    setDrag({
      kind,
      anchorMin: startMin,
      currentMin: clampMinute(startMin + (kind === 'create-plan' ? 45 : 30), 1440)
    })
  }

  const planPct = showPlan ? planRatio * 100 : 0
  const actualPct = showPlan ? (1 - planRatio) * 100 : 100

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 relative">
      {/* Crisp Column Header Strip when Plan vs. Actual is active */}
      {showPlan && (
        <div
          className="shrink-0 pl-[70px] pr-5 py-2 border-b flex items-center"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-canvas)'
          }}
        >
          <div
            className="flex items-center justify-between pr-2 min-w-0 shrink-0"
            style={{ width: `calc(${planPct}% - 4px)` }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono-horology text-[10.5px] uppercase tracking-[0.12em] font-medium text-[var(--ink-secondary)]">
                Plan Blueprint
              </span>
              <span className="font-mono-horology text-[10px] text-[var(--ink-tertiary)] truncate">
                {pendingPlanCount > 0 ? `${pendingPlanCount} pending` : 'Draft with AI →'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setRightPaneMode('ai-plan')}
              className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-medium hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer shrink-0"
              style={{
                borderColor: 'var(--border-hairline)',
                color: 'var(--accent-meridian)'
              }}
              title="Open AI Plan co-pilot on the right"
            >
              <Sparkles size={10} />
              <span>AI Plan</span>
            </button>
          </div>

          <div
            onPointerDown={(e) => {
              e.preventDefault()
              setResizingPlan(true)
            }}
            onDoubleClick={() => {
              setPlanRatio(0.38)
              void saveSettings({ ...settings, planPaneRatio: 0.38 })
            }}
            title="Drag to resize Plan / Actual split · Double-click to reset"
            className="w-[8px] shrink-0 cursor-col-resize flex items-center justify-center"
          >
            <div
              className="w-[2px] h-4 rounded-full"
              style={{
                backgroundColor: resizingPlan ? 'var(--accent-meridian)' : 'var(--border-hairline)'
              }}
            />
          </div>

          <div
            className="flex items-center justify-between pl-2.5 min-w-0 shrink-0"
            style={{ width: `calc(${actualPct}% - 4px)` }}
          >
            <span className="font-mono-horology text-[10.5px] uppercase tracking-[0.12em] font-medium text-[var(--ink-primary)]">
              Actual Trace
            </span>
            <span className="font-mono-horology text-[10.5px] text-[var(--ink-tertiary)]">
              {actualTotalMin > 0 ? `${formatDuration(actualTotalMin)} recorded` : 'Start from Plan or drag'}
            </span>
          </div>
        </div>
      )}

      {/* Scrollable Single-Day 24-Hour Rail */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto relative px-5 pb-12 pt-3">
        <div className="relative flex" style={{ height: totalHeight }}>
          {/* Left Horological Time Ruler */}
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

            {isToday && (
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

          {/* Single Focused Day Canvas: Plan (Left) | Resizable Divider | Actual (Right) */}
          <div
            ref={canvasWrapRef}
            className="flex-1 relative rounded-xl border flex overflow-hidden min-w-0"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)'
            }}
          >
            {/* Hour & Half-Hour Horizontal Hairlines across full day */}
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

            {/* Living Meridian Current-Time Line (only on Today) */}
            {isToday && (
              <div
                className="absolute left-0 right-0 z-[14] pointer-events-none flex items-center"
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

            {/* LEFT PLAN LANE (Default ON · Resizable) */}
            {showPlan && (
              <>
                <div
                  onPointerDown={(e) => startLaneCreate(e, 'create-plan')}
                  className="relative cursor-crosshair shrink-0 min-w-0"
                  style={{
                    width: `calc(${planPct}% - 4px)`,
                    backgroundColor: isDark ? 'rgba(255,255,255,0.014)' : 'rgba(25,24,22,0.014)'
                  }}
                >
                  {/* Drag-to-Create Plan Preview */}
                  {drag?.kind === 'create-plan' && (
                    <div
                      className="absolute left-1.5 right-1.5 rounded-lg border border-dashed z-30 pointer-events-none px-2.5 py-1 flex items-start justify-between text-[11px]"
                      style={{
                        top: minToPx(Math.min(drag.anchorMin, drag.currentMin)),
                        height: Math.max(24, minToPx(Math.abs(drag.currentMin - drag.anchorMin))),
                        backgroundColor: 'var(--accent-meridian-soft)',
                        borderColor: 'var(--accent-meridian)'
                      }}
                    >
                      <span className="font-medium text-[var(--ink-primary)]">New plan</span>
                      <span className="font-mono-horology text-[10px] text-[var(--accent-meridian)]">
                        {formatMin(Math.min(drag.anchorMin, drag.currentMin))}–
                        {formatMin(Math.max(drag.anchorMin, drag.currentMin))}
                      </span>
                    </div>
                  )}

                  {/* Rendered Plan Blocks with ▶ Start Now & ✓ Log as Planned */}
                  {plans.map((plan) => {
                    const cat = catMap.get(plan.categoryId) || categories[0]
                    const sub = cat?.subCategories.find((s) => s.id === plan.subCategoryId)
                    const color = cat?.color || '#4F6D8A'
                    const activePlanDrag =
                      drag && 'planId' in drag && drag.planId === plan.id ? drag : null
                    const pStart = activePlanDrag ? activePlanDrag.previewStart : plan.startMin
                    const pEnd = activePlanDrag ? activePlanDrag.previewEnd : plan.endMin
                    const top = minToPx(pStart)
                    const height = Math.max(24, minToPx(pEnd - pStart))
                    const cardHeight = height - 2
                    const compactPlan = cardHeight < 38
                    const trimmedNote = plan.note?.trim() || ''
                    const noteLines =
                      !compactPlan && trimmedNote
                        ? Math.min(8, Math.max(0, Math.floor((cardHeight - 44) / 15)))
                        : 0
                    const isEditingPlan = inlineEdit?.kind === 'plan' && inlineEdit.id === plan.id

                    return (
                      <div
                        key={plan.id}
                        data-block="true"
                        onPointerDown={(e) => {
                          if (e.button !== 0 || isEditingPlan) return
                          if ((e.target as HTMLElement).closest('button')) return
                          e.stopPropagation()
                          const clickMin = yToRawMinutes(e.clientY)
                          setDrag({
                            kind: 'move-plan',
                            planId: plan.id,
                            origStart: plan.startMin,
                            origEnd: plan.endMin,
                            grabOffsetMin: clickMin - plan.startMin,
                            previewStart: plan.startMin,
                            previewEnd: plan.endMin,
                            moved: false
                          })
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation()
                          setInlineEdit({ kind: 'plan', id: plan.id, value: plan.title })
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          setContextMenu({ x: e.clientX, y: e.clientY, plan })
                        }}
                        className="absolute left-1.5 right-1.5 rounded-lg border border-dashed overflow-hidden group transition-opacity cursor-grab active:cursor-grabbing"
                        style={{
                          top: top + 1,
                          height: cardHeight,
                          borderColor: hexToRgba(color, plan.completed ? 0.35 : 0.62),
                          backgroundColor: hexToRgba(color, isDark ? 0.14 : 0.075),
                          opacity: plan.completed ? 0.52 : 0.98,
                          zIndex: 11
                        }}
                      >
                        {/* Left subtle pigment edge */}
                        <div
                          className="absolute left-0 top-0 bottom-0 w-[3px] opacity-75"
                          style={{ backgroundColor: color }}
                        />

                        {/* Top Resize Handle */}
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation()
                            setDrag({
                              kind: 'resize-plan-top',
                              planId: plan.id,
                              origStart: plan.startMin,
                              origEnd: plan.endMin,
                              previewStart: plan.startMin,
                              previewEnd: plan.endMin
                            })
                          }}
                          className="absolute top-0 left-0 right-0 h-2 cursor-ns-resize z-20"
                        />

                        <div
                          className={`pl-2.5 pr-2 h-full flex ${
                            compactPlan ? 'flex-row items-center justify-between gap-1.5' : 'flex-col py-1'
                          }`}
                        >
                          {/* Top Row: Title + Action Launcher */}
                          <div className="flex items-center justify-between gap-1.5 min-w-0 shrink-0 leading-[16px]">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <CategoryIcon
                                name={cat?.icon || 'Compass'}
                                size={11}
                                style={{ color }}
                                className="shrink-0 opacity-85"
                              />
                              {isEditingPlan ? (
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
                                  className="flex-1 min-w-0 bg-[var(--bg-surface)] px-1.5 py-0.5 rounded text-[11.5px] font-medium outline-none selectable border border-[var(--border-strong)]"
                                />
                              ) : (
                                <span
                                  className={`text-[11.5px] font-medium truncate ${
                                    plan.completed
                                      ? 'line-through text-[var(--ink-tertiary)]'
                                      : 'text-[var(--ink-primary)]'
                                  }`}
                                >
                                  {plan.title}
                                </span>
                              )}
                            </div>

                            {!plan.completed && !isEditingPlan && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    void startPlanBlockNow(plan.id, selectedDate)
                                  }}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium border transition-all cursor-pointer opacity-80 group-hover:opacity-100 hover:scale-[1.03]"
                                  style={{
                                    backgroundColor: 'var(--bg-surface)',
                                    borderColor: hexToRgba(color, 0.5),
                                    color: 'var(--ink-primary)'
                                  }}
                                  title={
                                    isToday
                                      ? 'Start recording this block in Actual right now'
                                      : 'Log this block into Actual'
                                  }
                                >
                                  <Play size={8.5} fill={color} stroke={color} />
                                  <span>{isToday ? 'Start' : 'Log'}</span>
                                </button>
                                {isToday && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      void promotePlanToActual(plan.id, selectedDate)
                                    }}
                                    className="opacity-0 group-hover:opacity-100 w-5 h-5 rounded-md border flex items-center justify-center transition-opacity cursor-pointer"
                                    style={{
                                      backgroundColor: 'var(--bg-surface)',
                                      borderColor: 'var(--border-hairline)',
                                      color: 'var(--ink-secondary)'
                                    }}
                                    title="Already done on schedule? Log at planned time"
                                  >
                                    <Check size={10} />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {!compactPlan && (
                            <div className="mt-auto pt-0.5 flex flex-col gap-0.5 min-h-0">
                              {noteLines > 0 && (
                                <p
                                  className="text-[10.5px] leading-[15px] text-[var(--ink-secondary)] whitespace-pre-line break-words overflow-hidden"
                                  style={{
                                    display: '-webkit-box',
                                    WebkitBoxOrient: 'vertical',
                                    WebkitLineClamp: noteLines
                                  }}
                                >
                                  {trimmedNote}
                                </p>
                              )}
                              <div className="flex items-center justify-between gap-1.5 shrink-0 leading-[13px]">
                                <span className="text-[9.5px] text-[var(--ink-tertiary)] truncate">
                                  {sub ? `${cat?.name} · ${sub.name}` : cat?.name}
                                </span>
                                <span className="font-mono-horology text-[9.5px] text-[var(--ink-tertiary)] shrink-0">
                                  {formatMin(pStart)}–{formatMin(pEnd)}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Bottom Resize Handle */}
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation()
                            setDrag({
                              kind: 'resize-plan-bottom',
                              planId: plan.id,
                              origStart: plan.startMin,
                              origEnd: plan.endMin,
                              previewStart: plan.startMin,
                              previewEnd: plan.endMin
                            })
                          }}
                          className="absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize z-20"
                        />
                      </div>
                    )
                  })}
                </div>

                {/* Resizable Vertical Divider between Plan and Actual */}
                <div
                  onPointerDown={(e) => {
                    e.preventDefault()
                    setResizingPlan(true)
                  }}
                  onDoubleClick={() => {
                    setPlanRatio(0.38)
                    void saveSettings({ ...settings, planPaneRatio: 0.38 })
                  }}
                  title="Drag to resize Plan / Actual lanes · Double-click to reset"
                  className="w-[8px] shrink-0 cursor-col-resize relative group flex items-center justify-center z-[13]"
                >
                  <div
                    className="w-px h-full transition-colors group-hover:w-[2px] group-hover:bg-[var(--accent-meridian)]"
                    style={{
                      backgroundColor: resizingPlan ? 'var(--accent-meridian)' : 'var(--border-hairline)'
                    }}
                  />
                </div>
              </>
            )}

            {/* RIGHT ACTUAL TRACE LANE */}
            <div
              onPointerDown={(e) => startLaneCreate(e, 'create-trace')}
              className="flex-1 relative cursor-crosshair min-w-0"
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
                        void addTimelineTrace(g.startMin, g.endMin, undefined, selectedDate)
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
              {drag?.kind === 'create-trace' && (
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
                const isSelected = selectedTraceId === trace.id
                const activeDrag =
                  drag && 'traceId' in drag && drag.traceId === trace.id ? drag : null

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
                const noteMaxLines =
                  !compactCard && trimmedNote
                    ? Math.min(14, Math.max(0, Math.floor((cardHeight - 42) / 15)))
                    : 0
                const isInlineEditing =
                  inlineEdit?.kind === 'trace' && inlineEdit.id === trace.id

                return (
                  <div
                    key={trace.id}
                    data-block="true"
                    onPointerDown={(e) => {
                      if (e.button !== 0 || isInlineEditing) return
                      e.stopPropagation()
                      selectTrace(trace.id, selectedDate)
                      const clickMin = yToRawMinutes(e.clientY)
                      setDrag({
                        kind: e.altKey ? 'duplicate' : 'move',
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
                      setInlineEdit({ kind: 'trace', id: trace.id, value: trace.title })
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      selectTrace(trace.id, selectedDate)
                      setContextMenu({ x: e.clientX, y: e.clientY, trace })
                    }}
                    className="absolute rounded-lg overflow-hidden transition-shadow group cursor-grab active:cursor-grabbing"
                    style={{
                      top: top + 1,
                      height: cardHeight,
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
                        selectTrace(trace.id, selectedDate)
                        setDrag({
                          kind: 'resize-top',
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
                        selectTrace(trace.id, selectedDate)
                        setDrag({
                          kind: 'resize-bottom',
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
              {drag?.kind === 'duplicate' && drag.moved && (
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
          {contextMenu.trace &&
            (() => {
              const activeCtxCat = catMap.get(contextMenu.trace.categoryId) || categories[0]
              return (
                <>
                  <div className="px-2 py-1 text-[10px] font-mono-horology uppercase tracking-[0.08em] text-[var(--ink-tertiary)]">
                    Category
                  </div>
                  <div
                    className="grid grid-cols-2 gap-1 px-1 pb-1.5 border-b"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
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
                              selectedDate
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

                  {activeCtxCat && activeCtxCat.subCategories.length > 0 && (
                    <div
                      className="px-1 py-1.5 border-b space-y-1"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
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
                              selectedDate
                            )
                            setContextMenu(null)
                          }}
                          className="px-2 py-0.5 rounded-md text-[10.5px] border transition-colors cursor-pointer"
                          style={{
                            backgroundColor: !contextMenu.trace.subCategoryId
                              ? 'var(--ink-primary)'
                              : 'transparent',
                            borderColor: !contextMenu.trace.subCategoryId
                              ? 'var(--ink-primary)'
                              : 'var(--border-hairline)',
                            color: !contextMenu.trace.subCategoryId
                              ? 'var(--bg-surface)'
                              : 'var(--ink-secondary)'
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
                                  selectedDate
                                )
                                setContextMenu(null)
                              }}
                              className="px-2 py-0.5 rounded-md text-[10.5px] border transition-colors cursor-pointer"
                              style={{
                                backgroundColor: subActive
                                  ? hexToRgba(activeCtxCat.color, 0.2)
                                  : 'transparent',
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
                        kind: 'trace',
                        id: contextMenu.trace!.id,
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
                      void duplicateTrace(t.id, clampMinute(t.endMin, 1425), selectedDate)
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
                      void deleteTrace(contextMenu.trace!.id, selectedDate)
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
              {isToday && (
                <button
                  type="button"
                  onClick={() => {
                    void startPlanBlockNow(contextMenu.plan!.id, selectedDate)
                    setContextMenu(null)
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-medium cursor-pointer"
                >
                  <Play size={12} style={{ color: 'var(--accent-meridian)' }} />
                  <span>Start Recording Now</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  void promotePlanToActual(contextMenu.plan!.id, selectedDate)
                  setContextMenu(null)
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] cursor-pointer"
              >
                <Check size={12} />
                <span>Log at Planned Time</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInlineEdit({
                    kind: 'plan',
                    id: contextMenu.plan!.id,
                    value: contextMenu.plan!.title
                  })
                  setContextMenu(null)
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] cursor-pointer"
              >
                Rename Plan Inline
              </button>
              <button
                type="button"
                onClick={() => {
                  void deletePlanBlock(contextMenu.plan!.id, selectedDate)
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
