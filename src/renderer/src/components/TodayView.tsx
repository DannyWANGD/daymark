import {
  Anchor,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Redo2,
  SlidersHorizontal,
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
  parseDateKey
} from '@shared/time'
import type { TimelineDensity } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { StreamPane } from './StreamPane'
import { Timeline24h } from './Timeline24h'
import { TraceInspector } from './TraceInspector'

export function TodayView() {
  const {
    day,
    todayKey,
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
  const [viewMenuOpen, setViewMenuOpen] = useState(false)
  const [rightWidth, setRightWidth] = useState<number>(() => settings.rightPaneWidth ?? 340)
  const [resizingRight, setResizingRight] = useState(false)
  const anchorsRef = useRef<HTMLDivElement>(null)
  const viewMenuRef = useRef<HTMLDivElement>(null)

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

  // Dismiss open header popovers on outside click or ESC
  useEffect(() => {
    if (!anchorsMenuOpen && !viewMenuOpen) return
    const close = (e: MouseEvent) => {
      if (anchorsMenuOpen && anchorsRef.current && !anchorsRef.current.contains(e.target as Node)) {
        setAnchorsMenuOpen(false)
      }
      if (viewMenuOpen && viewMenuRef.current && !viewMenuRef.current.contains(e.target as Node)) {
        setViewMenuOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAnchorsMenuOpen(false)
        setViewMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [anchorsMenuOpen, viewMenuOpen])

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
      {/* Top Editorial Day Header — Calm Subtraction Hierarchy */}
      <div
        className="shrink-0 px-6 pt-4 pb-3.5 border-b flex items-center justify-between gap-4"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-hairline)'
        }}
      >
        {/* Left: Sculptural Date, Inline Quiet Coverage & Editable Headline */}
        <div className="min-w-0 flex-1">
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

            <h1 className="font-serif-editorial text-[26px] leading-none text-[var(--ink-primary)] px-1 flex items-baseline gap-2">
              <span>{dayAndMonth}</span>
              <span className="text-[18px] text-[var(--ink-tertiary)] font-normal">{yearLabel}</span>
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

            {/* Always-available quiet coverage indicator */}
            <div className="flex items-center gap-2 pl-2 ml-0.5 border-l" style={{ borderColor: 'var(--border-hairline)' }}>
              <span className="font-mono-horology text-[11px] text-[var(--ink-secondary)]">
                {formatDuration(loggedMinutes)}
              </span>
              <div
                className="w-12 h-1 rounded-full overflow-hidden hidden sm:block"
                style={{ backgroundColor: 'var(--bg-muted)' }}
                title={`${coveragePct}% of 24 hours marked`}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${coveragePct}%`, backgroundColor: 'var(--accent-meridian)' }}
                />
              </div>
            </div>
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
              className="flex-1 min-w-0 bg-transparent font-italic-editorial text-[16px] text-[var(--ink-secondary)] focus:text-[var(--ink-primary)] outline-none selectable"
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

        {/* Right: Restrained 3-Action Bar (Anchors · Plan My Day · View) + Subtle Undo/Redo */}
        <div className="flex items-center gap-2 shrink-0">
          {/* 1. Daily Anchors Popover */}
          <div className="relative" ref={anchorsRef}>
            <button
              type="button"
              onClick={() => {
                setViewMenuOpen(false)
                setAnchorsMenuOpen((o) => !o)
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
              style={{
                backgroundColor: anchorsMenuOpen ? 'var(--bg-surface)' : 'var(--bg-elevated)',
                borderColor: anchorsMenuOpen ? 'var(--border-strong)' : 'var(--border-hairline)',
                color: 'var(--ink-secondary)'
              }}
              title="Stamp recurring daily anchors (Sleep, Lunch, Nap, Walk)"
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

          {/* 2. Prominent AI Plan My Day */}
          <button
            type="button"
            onClick={() => setPlanModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
              boxShadow: 'var(--shadow-subtle)'
            }}
            title="AI Gentle Plan My Day (aligned to your circadian energy peak)"
          >
            <Sparkles size={12.5} style={{ color: 'var(--accent-meridian)' }} />
            <span>Plan My Day</span>
          </button>

          {/* 3. Unified Canvas View Popover (1d/2d · Plan Track · Density) */}
          <div className="relative" ref={viewMenuRef}>
            <button
              type="button"
              onClick={() => {
                setAnchorsMenuOpen(false)
                setViewMenuOpen((o) => !o)
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
              style={{
                backgroundColor: viewMenuOpen ? 'var(--bg-surface)' : 'var(--bg-elevated)',
                borderColor:
                  viewMenuOpen || settings.showPlanTrack
                    ? 'var(--border-strong)'
                    : 'var(--border-hairline)',
                color: 'var(--ink-primary)'
              }}
              title="Timeline view preferences (Columns, Plan track, Density)"
            >
              <SlidersHorizontal size={12.5} style={{ color: 'var(--accent-meridian)' }} />
              <span>View</span>
              <span className="font-mono-horology text-[10px] text-[var(--ink-tertiary)]">
                {twoDayMode ? '2d' : '1d'}
                {settings.showPlanTrack ? '·P' : ''}
              </span>
            </button>

            {viewMenuOpen && (
              <div
                className="absolute right-0 mt-2 w-64 rounded-2xl border p-3.5 z-40 space-y-3.5"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  boxShadow: 'var(--shadow-float)'
                }}
              >
                {/* Columns */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono-horology uppercase tracking-[0.1em] text-[var(--ink-tertiary)]">
                    <span>Canvas Columns</span>
                    <Columns2 size={11} />
                  </div>
                  <div
                    className="grid grid-cols-2 p-0.5 rounded-lg border text-[11.5px]"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                  >
                    {([1, 2] as const).map((cols) => {
                      const active = (settings.todayColumns ?? 2) === cols
                      return (
                        <button
                          key={cols}
                          type="button"
                          onClick={() => {
                            if (!active) void toggleTodayColumns()
                          }}
                          className="py-1 rounded-md font-medium transition-colors cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                            color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                            boxShadow: active ? 'var(--shadow-subtle)' : 'none'
                          }}
                        >
                          {cols === 2 ? '2-Day (4:6)' : '1-Day Focus'}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Plan vs. Actual Track */}
                <div className="flex items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                  <div>
                    <div className="text-xs font-medium text-[var(--ink-primary)]">Plan vs. Actual</div>
                    <div className="text-[10.5px] text-[var(--ink-tertiary)]">Optional ghost plan lane (S)</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void togglePlanTrack()}
                    className="w-10 h-5 rounded-full transition-colors relative cursor-pointer shrink-0"
                    style={{
                      backgroundColor: settings.showPlanTrack ? 'var(--accent-meridian)' : 'var(--bg-muted)'
                    }}
                  >
                    <span
                      className="block w-4 h-4 rounded-full bg-white transition-transform absolute top-0.5"
                      style={{
                        transform: settings.showPlanTrack ? 'translateX(22px)' : 'translateX(2px)'
                      }}
                    />
                  </button>
                </div>

                {/* Timeline Vertical Density */}
                <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                  <div className="text-[10px] font-mono-horology uppercase tracking-[0.1em] text-[var(--ink-tertiary)]">
                    Vertical Scale
                  </div>
                  <div
                    className="grid grid-cols-3 p-0.5 rounded-lg border text-[11px]"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                  >
                    {(['compact', 'balanced', 'expanded'] as TimelineDensity[]).map((d) => {
                      const active = settings.timelineDensity === d
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => handleDensity(d)}
                          className="py-1 rounded-md capitalize font-medium transition-colors cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                            color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                            boxShadow: active ? 'var(--shadow-subtle)' : 'none'
                          }}
                        >
                          {d}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4. Subtle Undo / Redo Ghost Icons */}
          <div className="flex items-center gap-0.5 pl-1 border-l" style={{ borderColor: 'var(--border-hairline)' }}>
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
