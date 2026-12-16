import { Camera, Copy } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  clampMinute,
  formatDuration,
  formatMin,
  getEffectiveEndMin,
  getNowMinutes,
  hexToRgba,
  snapMinute,
  toDateKey
} from '@shared/time'
import type { Category, TimelineDensity, TraceEntry } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { CategoryIcon } from './CategoryIcon'

const DENSITY_PX: Record<TimelineDensity, number> = {
  compact: 46,
  balanced: 62,
  expanded: 86
}

interface PositionedTrace {
  trace: TraceEntry
  effectiveEnd: number
  col: number
  totalCols: number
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

type DragState =
  | {
      kind: 'create'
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

export function Timeline24h() {
  const {
    day,
    selectedDate,
    categories,
    settings,
    selectedTraceId,
    selectTrace,
    addTimelineTrace,
    updateTrace,
    duplicateTrace
  } = useDaymarkStore()

  const scrollRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const [nowMin, setNowMin] = useState(() => getNowMinutes())
  const [drag, setDrag] = useState<DragState | null>(null)
  const didInitialScrollRef = useRef(false)

  const hourHeight = DENSITY_PX[settings.timelineDensity] || 62
  const totalHeight = hourHeight * 24
  const isToday = selectedDate === toDateKey()
  const isDark = settings.theme === 'obsidian'

  const catMap = useMemo(() => new Map<string, Category>(categories.map((c) => [c.id, c])), [categories])

  useEffect(() => {
    const id = setInterval(() => setNowMin(getNowMinutes()), 15000)
    return () => clearInterval(id)
  }, [])

  // Gentle auto-scroll to active part of the day on first open
  useEffect(() => {
    if (!scrollRef.current || didInitialScrollRef.current) return
    const targetHour = isToday ? Math.max(0, Math.floor(nowMin / 60) - 2.5) : 7.5
    scrollRef.current.scrollTop = targetHour * hourHeight
    didInitialScrollRef.current = true
  }, [hourHeight, isToday, nowMin])

  const yToMinutes = (clientY: number, fineSnap: boolean): number => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return 0
    const relY = Math.max(0, Math.min(totalHeight, clientY - rect.top))
    const rawMin = (relY / totalHeight) * 1440
    const step = fineSnap ? 5 : settings.snapMinutes
    return snapMinute(rawMin, step)
  }

  // Global pointer tracking during drag/resize
  useEffect(() => {
    if (!drag) return

    const onPointerMove = (e: PointerEvent) => {
      const m = yToMinutes(e.clientY, e.shiftKey)
      setDrag((prev) => {
        if (!prev) return null
        if (prev.kind === 'create') {
          return { ...prev, currentMin: m }
        }
        if (prev.kind === 'move' || prev.kind === 'duplicate') {
          const dur = prev.origEnd - prev.origStart
          const step = e.shiftKey ? 5 : settings.snapMinutes
          const rawStart = snapMinute(m - prev.grabOffsetMin, step)
          const clampedStart = clampMinute(rawStart, 1440 - dur)
          return {
            ...prev,
            kind: e.altKey ? 'duplicate' : 'move',
            previewStart: clampedStart,
            previewEnd: clampedStart + dur,
            moved: prev.moved || Math.abs(clampedStart - prev.origStart) >= 5
          }
        }
        if (prev.kind === 'resize-top') {
          const nextStart = clampMinute(Math.min(m, prev.origEnd - 10), prev.origEnd - 10)
          return { ...prev, previewStart: nextStart }
        }
        if (prev.kind === 'resize-bottom') {
          const nextEnd = clampMinute(Math.max(m, prev.origStart + 10), 1440)
          return { ...prev, previewEnd: nextEnd }
        }
        return prev
      })
    }

    const onPointerUp = () => {
      const finished = drag
      setDrag(null)
      if (!finished) return

      if (finished.kind === 'create') {
        const start = Math.min(finished.anchorMin, finished.currentMin)
        const end = Math.max(finished.anchorMin, finished.currentMin)
        const finalEnd = end - start >= 10 ? end : clampMinute(start + 30, 1440)
        void addTimelineTrace(start, finalEnd)
      } else if (finished.kind === 'duplicate' && finished.moved) {
        void duplicateTrace(finished.traceId, finished.previewStart)
      } else if (finished.kind === 'move' && finished.moved) {
        void updateTrace(
          finished.traceId,
          { startMin: finished.previewStart, endMin: finished.previewEnd, isOngoing: false },
          true
        )
      } else if (finished.kind === 'resize-top' && finished.previewStart !== finished.origStart) {
        void updateTrace(finished.traceId, { startMin: finished.previewStart }, true)
      } else if (finished.kind === 'resize-bottom' && finished.previewEnd !== finished.origEnd) {
        void updateTrace(finished.traceId, { endMin: finished.previewEnd, isOngoing: false }, true)
      }
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [drag, settings.snapMinutes, totalHeight])

  const positioned = useMemo(
    () => layoutTraces(day?.traces || [], isToday, nowMin),
    [day?.traces, isToday, nowMin]
  )

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    if ((e.target as HTMLElement).closest('[data-trace-block="true"]')) return
    const startMin = yToMinutes(e.clientY, e.shiftKey)
    setDrag({ kind: 'create', anchorMin: startMin, currentMin: clampMinute(startMin + 30, 1440) })
  }

  const minToPx = (m: number): number => (m / 1440) * totalHeight

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto relative px-5 pb-12 pt-3">
      <div className="relative flex" style={{ height: totalHeight }}>
        {/* Left Horological Time Ruler */}
        <div className="w-14 shrink-0 relative select-none pr-3">
          {Array.from({ length: 25 }, (_, hour) => (
            <div
              key={hour}
              className="absolute right-3 -translate-y-1/2 font-mono-horology text-[11px] text-[var(--ink-tertiary)]"
              style={{ top: hour * hourHeight }}
            >
              {`${String(hour).padStart(2, '0')}:00`}
            </div>
          ))}

          {/* Current time readout pill on Today */}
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

        {/* Main 24h Interactive Surface */}
        <div
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          className="flex-1 relative rounded-xl border cursor-crosshair"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)'
          }}
        >
          {/* Hour & Half-Hour Grid Lines */}
          {Array.from({ length: 24 }, (_, hour) => (
            <div
              key={hour}
              className="absolute left-0 right-0 pointer-events-none"
              style={{ top: hour * hourHeight, height: hourHeight }}
            >
              {hour > 0 && (
                <div
                  className="w-full h-px"
                  style={{ backgroundColor: 'var(--border-hairline)' }}
                />
              )}
              <div
                className="w-full border-t border-dashed opacity-45"
                style={{
                  marginTop: hourHeight / 2,
                  borderColor: 'var(--border-hairline)'
                }}
              />
            </div>
          ))}

          {/* Living Meridian Current-Time Hairline */}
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

          {/* Drag-to-Create Preview Ghost */}
          {drag?.kind === 'create' && (
            <div
              className="absolute left-2 right-2 rounded-lg border border-dashed z-30 pointer-events-none px-3 py-1.5 flex items-start justify-between"
              style={{
                top: minToPx(Math.min(drag.anchorMin, drag.currentMin)),
                height: Math.max(
                  24,
                  minToPx(Math.abs(drag.currentMin - drag.anchorMin))
                ),
                backgroundColor: 'var(--accent-meridian-soft)',
                borderColor: 'var(--accent-meridian)'
              }}
            >
              <span className="text-xs font-medium text-[var(--ink-primary)]">New trace</span>
              <span className="font-mono-horology text-[11px] text-[var(--accent-meridian)]">
                {formatMin(Math.min(drag.anchorMin, drag.currentMin))} –{' '}
                {formatMin(Math.max(drag.anchorMin, drag.currentMin))} (
                {formatDuration(Math.abs(drag.currentMin - drag.anchorMin))})
              </span>
            </div>
          )}

          {/* Rendered Trace Blocks */}
          {positioned.map(({ trace, effectiveEnd, col, totalCols }) => {
            const cat = catMap.get(trace.categoryId) || categories[0]
            const color = cat?.color || '#4F6D8A'
            const isSelected = selectedTraceId === trace.id
            const isBeingDragged =
              drag &&
              drag.kind !== 'create' &&
              drag.traceId === trace.id

            const displayStart =
              isBeingDragged && drag.kind !== 'duplicate' ? drag.previewStart : trace.startMin
            const displayEnd =
              isBeingDragged && drag.kind !== 'duplicate' ? drag.previewEnd : effectiveEnd

            const top = minToPx(displayStart)
            const height = Math.max(22, minToPx(displayEnd - displayStart))
            const durationMin = Math.max(5, displayEnd - displayStart)
            const widthPct = 100 / totalCols
            const leftPct = col * widthPct
            const compactCard = height < 36

            return (
              <div
                key={trace.id}
                data-trace-block="true"
                onPointerDown={(e) => {
                  if (e.button !== 0) return
                  e.stopPropagation()
                  selectTrace(trace.id)
                  const clickMin = yToMinutes(e.clientY, e.shiftKey)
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
                className="absolute rounded-lg overflow-hidden transition-shadow group cursor-grab active:cursor-grabbing"
                style={{
                  top: top + 1,
                  height: height - 2,
                  left: `calc(${leftPct}% + 6px)`,
                  width: `calc(${widthPct}% - 12px)`,
                  backgroundColor: hexToRgba(color, isDark ? (isSelected ? 0.34 : 0.25) : isSelected ? 0.18 : 0.12),
                  border: `1px solid ${isSelected ? color : hexToRgba(color, isDark ? 0.44 : 0.26)}`,
                  boxShadow: isSelected ? `0 0 0 1px ${hexToRgba(color, 0.35)}, var(--shadow-subtle)` : 'none',
                  zIndex: isSelected ? 15 : 10
                }}
              >
                {/* Left crisp mineral pigment bar */}
                <div
                  className="absolute left-0 top-0 bottom-0 w-[3.5px]"
                  style={{ backgroundColor: color }}
                />

                {/* Top Resize Handle */}
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    selectTrace(trace.id)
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

                {/* Content */}
                <div
                  className={`pl-3 pr-2.5 h-full flex ${compactCard ? 'flex-row items-center justify-between gap-2' : 'flex-col justify-between py-1.5'}`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {trace.isOngoing && isToday ? (
                      <span
                        className="w-1.5 h-1.5 rounded-full animate-pulse-gentle shrink-0"
                        style={{ backgroundColor: 'var(--accent-meridian)' }}
                      />
                    ) : (
                      <CategoryIcon name={cat?.icon || 'Compass'} size={12} style={{ color }} className="shrink-0 opacity-90" />
                    )}
                    <span className="text-[12.5px] font-medium truncate text-[var(--ink-primary)]">
                      {trace.title}
                    </span>
                    {trace.attachments.length > 0 && (
                      <Camera size={11} className="shrink-0 text-[var(--ink-secondary)] opacity-75" />
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 shrink-0">
                    {!compactCard && (
                      <span className="text-[11px] text-[var(--ink-secondary)] truncate">
                        {cat?.name}
                        {trace.note?.trim() ? ` · ${trace.note.trim()}` : ''}
                      </span>
                    )}
                    <span className="font-mono-horology text-[10.5px] text-[var(--ink-secondary)] shrink-0">
                      {compactCard
                        ? formatDuration(durationMin)
                        : `${formatMin(displayStart)}–${formatMin(displayEnd)} · ${formatDuration(durationMin)}`}
                    </span>
                  </div>
                </div>

                {/* Bottom Resize Handle */}
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    selectTrace(trace.id)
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
              className="absolute left-2 right-2 rounded-lg border border-dashed z-30 pointer-events-none px-3 py-1.5 flex items-center justify-between"
              style={{
                top: minToPx(drag.previewStart),
                height: Math.max(24, minToPx(drag.previewEnd - drag.previewStart)),
                backgroundColor: 'var(--accent-meridian-soft)',
                borderColor: 'var(--accent-meridian)'
              }}
            >
              <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink-primary)]">
                <Copy size={12} /> Duplicate here
              </span>
              <span className="font-mono-horology text-[11px] text-[var(--accent-meridian)]">
                {formatMin(drag.previewStart)} – {formatMin(drag.previewEnd)}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
