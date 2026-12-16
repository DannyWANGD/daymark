import {
  Anchor,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Redo2,
  Sparkles,
  Undo2
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  addDays,
  formatDuration,
  formatMin,
  getEffectiveEndMin,
  getNowMinutes,
  parseDateKey,
  toDateKey
} from '@shared/time'
import type { TimelineDensity } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { StreamPane } from './StreamPane'
import { Timeline24h } from './Timeline24h'
import { TraceInspector } from './TraceInspector'

export function TodayView() {
  const {
    day,
    selectedDate,
    selectDate,
    updateHeadline,
    rightPaneMode,
    setRightPaneMode,
    setActiveView,
    setPlanModalOpen,
    settings,
    saveSettings,
    togglePlanTrack,
    toggleTodayColumns,
    anchors,
    applyAnchorsToDate,
    undoStack,
    redoStack,
    undo,
    redo,
    showToast
  } = useDaymarkStore()

  const [headlineDraft, setHeadlineDraft] = useState('')
  const [namingBusy, setNamingBusy] = useState(false)
  const [anchorsMenuOpen, setAnchorsMenuOpen] = useState(false)
  const [rightWidth, setRightWidth] = useState<number>(() => settings.rightPaneWidth ?? 340)
  const [resizingRight, setResizingRight] = useState(false)
  const anchorsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setRightWidth(settings.rightPaneWidth ?? 340)
  }, [settings.rightPaneWidth])

  useEffect(() => {
    if (!resizingRight) return
    let latestW = rightWidth
    const onMove = (e: PointerEvent) => {
      const next = Math.max(270, Math.min(520, Math.round(window.innerWidth - e.clientX)))
      latestW = next
      setRightWidth(next)
    }
    const onUp = () => {
      setResizingRight(false)
      void saveSettings({ ...settings, rightPaneWidth: latestW })
    }
    document.body.style.cursor = 'col-resize'
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      document.body.style.cursor = ''
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [resizingRight])

  const todayKey = toDateKey()
  const isToday = selectedDate === todayKey
  const dateObj = parseDateKey(selectedDate)
  const dayAndMonth = dateObj.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  })
  const yearLabel = String(dateObj.getFullYear())

  useEffect(() => {
    setHeadlineDraft(day?.headline || '')
  }, [day?.date, day?.headline])

  useEffect(() => {
    if (!anchorsMenuOpen) return
    const close = (e: MouseEvent) => {
      if (anchorsRef.current && !anchorsRef.current.contains(e.target as Node)) {
        setAnchorsMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [anchorsMenuOpen])

  const loggedMinutes = (day?.traces || []).reduce((acc, t) => {
    const end = getEffectiveEndMin(t, isToday, getNowMinutes())
    return acc + Math.max(0, end - t.startMin)
  }, 0)

  const coveragePct = Math.min(100, Math.round((loggedMinutes / 1440) * 100))

  const handleDensity = (density: TimelineDensity) => {
    void saveSettings({ ...settings, timelineDensity: density })
  }

  const handleAutoHeadline = async () => {
    if (!day || namingBusy) return
    if (!settings.ai.enabled) {
      setActiveView('settings')
      showToast('Enable DeepSeek / AI in Settings first')
      return
    }
    if (day.traces.length === 0) {
      showToast('Record at least one trace before drafting a headline')
      return
    }
    setNamingBusy(true)
    try {
      const suggestion = await window.daymark.generateHeadlineAI(day)
      if (suggestion) {
        setHeadlineDraft(suggestion)
        await updateHeadline(suggestion)
        showToast('Drafted headline with AI')
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not draft headline')
    } finally {
      setNamingBusy(false)
    }
  }

  const twoDayMode = (settings.todayColumns ?? 2) === 2

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {/* Top Editorial Day Header */}
      <div
        className="shrink-0 px-6 pt-4 pb-3.5 border-b flex flex-wrap items-end justify-between gap-3"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-hairline)'
        }}
      >
        <div className="min-w-0 flex-1">
          {/* Date navigation row */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => void selectDate(addDays(selectedDate, -1))}
              className="w-7 h-7 rounded-lg border flex items-center justify-center transition-colors hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)' }}
              title="Previous day (←)"
            >
              <ChevronLeft size={14} />
            </button>

            <h1 className="font-serif-editorial text-[27px] leading-none text-[var(--ink-primary)] px-1 flex items-baseline gap-2">
              <span>{dayAndMonth}</span>
              <span className="text-[19px] text-[var(--ink-tertiary)] font-normal">{yearLabel}</span>
            </h1>

            <button
              type="button"
              onClick={() => void selectDate(addDays(selectedDate, 1))}
              className="w-7 h-7 rounded-lg border flex items-center justify-center transition-colors hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)' }}
              title="Next day — step right to see Today + Tomorrow (→)"
            >
              <ChevronRight size={14} />
            </button>

            {!isToday && (
              <button
                type="button"
                onClick={() => void selectDate(todayKey)}
                className="px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Today
              </button>
            )}
          </div>

          {/* Daily Headline + AI Title */}
          <div className="mt-1.5 flex items-center gap-2 max-w-[640px]">
            <input
              value={headlineDraft}
              onChange={(e) => setHeadlineDraft(e.target.value)}
              onBlur={() => {
                if (headlineDraft !== (day?.headline || '')) {
                  void updateHeadline(headlineDraft)
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
              }}
              placeholder="Name this day in a single quiet line..."
              className="flex-1 min-w-0 bg-transparent font-italic-editorial text-[16.5px] text-[var(--ink-secondary)] focus:text-[var(--ink-primary)] outline-none selectable"
            />
            {settings.ai.enabled && (
              <button
                type="button"
                disabled={namingBusy}
                onClick={() => void handleAutoHeadline()}
                className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-medium transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-40 cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--accent-meridian)' }}
                title="Draft a headline for this day with AI"
              >
                <Sparkles size={10.5} />
                <span>{namingBusy ? 'Drafting…' : 'AI Title'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Compact Control Strip — Clean, Uncluttered, Purposeful */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {/* 1d / 2d Column Toggle */}
          <button
            type="button"
            onClick={() => void toggleTodayColumns()}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)'
            }}
            title="Switch between 1-Day and 2-Day side-by-side canvas"
          >
            <Columns2 size={13} style={{ color: 'var(--accent-meridian)' }} />
            <span className="font-mono-horology">{twoDayMode ? '2-Day' : '1-Day'}</span>
          </button>

          {/* Optional Plan vs Actual Toggle (S) */}
          <button
            type="button"
            onClick={() => void togglePlanTrack()}
            className="px-2.5 py-1.5 rounded-xl border text-[11.5px] font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor: settings.showPlanTrack ? 'var(--accent-meridian-soft)' : 'var(--bg-elevated)',
              borderColor: settings.showPlanTrack ? 'var(--accent-meridian)' : 'var(--border-hairline)',
              color: settings.showPlanTrack ? 'var(--ink-primary)' : 'var(--ink-secondary)'
            }}
            title="Toggle optional Plan vs. Actual split lane (S)"
          >
            Plan
          </button>

          {/* Daily Anchors Popover */}
          <div className="relative" ref={anchorsRef}>
            <button
              type="button"
              onClick={() => setAnchorsMenuOpen((o) => !o)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--ink-secondary)'
              }}
              title="Stamp recurring daily anchors (Sleep, Lunch, Walk)"
            >
              <Anchor size={12.5} />
              <span>Anchors</span>
            </button>

            {anchorsMenuOpen && (
              <div
                className="absolute right-0 mt-2 w-64 rounded-2xl border p-2 z-40 space-y-1"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  boxShadow: 'var(--shadow-float)'
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    void applyAnchorsToDate(selectedDate)
                    setAnchorsMenuOpen(false)
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium cursor-pointer"
                  style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                >
                  Stamp All Enabled Anchors
                </button>
                <div className="pt-1 border-t space-y-0.5" style={{ borderColor: 'var(--border-hairline)' }}>
                  {anchors.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        void applyAnchorsToDate(selectedDate, a.id)
                        setAnchorsMenuOpen(false)
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] cursor-pointer"
                    >
                      <span className="truncate">{a.title}</span>
                      <span className="font-mono-horology text-[10px] text-[var(--ink-tertiary)] shrink-0 ml-2">
                        {formatMin(a.startMin)}–{formatMin(a.endMin)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Prominent AI Actions: Plan My Day + Reflect */}
          <button
            type="button"
            onClick={() => setPlanModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)'
            }}
            title="AI Gentle Plan My Day (aligned to your circadian energy peak)"
          >
            <Sparkles size={12.5} style={{ color: 'var(--accent-meridian)' }} />
            <span>Plan My Day</span>
          </button>

          {/* Compact Coverage + Density + Undo */}
          <div className="hidden xl:flex items-center gap-2 pl-1">
            <div className="text-right">
              <div className="font-mono-horology text-[11px] font-medium text-[var(--ink-primary)]">
                {formatDuration(loggedMinutes)}
              </div>
              <div className="mt-0.5 w-16 h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-muted)' }}>
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${coveragePct}%`, backgroundColor: 'var(--accent-meridian)' }}
                />
              </div>
            </div>

            <div
              className="flex items-center p-0.5 rounded-lg border text-[10.5px]"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)'
              }}
            >
              {(['compact', 'balanced', 'expanded'] as TimelineDensity[]).map((d) => {
                const active = settings.timelineDensity === d
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleDensity(d)}
                    className="px-1.5 py-0.5 rounded capitalize transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                      color: active ? 'var(--ink-primary)' : 'var(--ink-tertiary)'
                    }}
                  >
                    {d[0].toUpperCase()}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={() => void undo()}
              className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors disabled:opacity-25 hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 size={13.5} />
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={() => void redo()}
              className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors disabled:opacity-25 hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
              title="Redo (Ctrl+Shift+Z)"
            >
              <Redo2 size={13.5} />
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Body: Resizable 1-Day / 2-Day 24-Hour Timeline + Resizable Right Context Pane */}
      <div className="flex-1 flex min-h-0">
        <Timeline24h />

        {/* Vertical Splitter Handle between Timeline and Stream/Inspector */}
        <div
          onPointerDown={(e) => {
            e.preventDefault()
            setResizingRight(true)
          }}
          onDoubleClick={() => {
            setRightWidth(340)
            void saveSettings({ ...settings, rightPaneWidth: 340 })
          }}
          title="Drag to resize Stream / Inspector panel · Double-click to reset"
          className="w-[6px] shrink-0 cursor-col-resize relative group flex items-center justify-center"
        >
          <div
            className="w-px h-full transition-colors group-hover:w-[2px] group-hover:bg-[var(--accent-meridian)]"
            style={{
              backgroundColor: resizingRight ? 'var(--accent-meridian)' : 'var(--border-hairline)'
            }}
          />
        </div>

        {/* Right Pane: Interstitial Stream <-> Trace Inspector */}
        <section
          className="shrink-0 flex flex-col min-h-0"
          style={{
            width: rightWidth,
            backgroundColor: 'var(--bg-canvas)'
          }}
        >
          <div
            className="shrink-0 px-4 py-2.5 border-b flex items-center justify-between"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div
              className="grid grid-cols-2 p-0.5 rounded-lg border w-full text-xs"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)'
              }}
            >
              <button
                type="button"
                onClick={() => setRightPaneMode('stream')}
                className="py-1.5 rounded-md font-medium transition-all cursor-pointer"
                style={{
                  backgroundColor: rightPaneMode === 'stream' ? 'var(--bg-surface)' : 'transparent',
                  color: rightPaneMode === 'stream' ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                  boxShadow: rightPaneMode === 'stream' ? 'var(--shadow-subtle)' : 'none'
                }}
              >
                Stream
              </button>
              <button
                type="button"
                onClick={() => setRightPaneMode('inspector')}
                className="py-1.5 rounded-md font-medium transition-all cursor-pointer"
                style={{
                  backgroundColor: rightPaneMode === 'inspector' ? 'var(--bg-surface)' : 'transparent',
                  color: rightPaneMode === 'inspector' ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                  boxShadow: rightPaneMode === 'inspector' ? 'var(--shadow-subtle)' : 'none'
                }}
              >
                Inspector
              </button>
            </div>
          </div>

          {rightPaneMode === 'stream' ? <StreamPane /> : <TraceInspector />}
        </section>
      </div>
    </div>
  )
}
