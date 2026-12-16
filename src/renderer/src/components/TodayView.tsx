import { ChevronLeft, ChevronRight, Redo2, Sparkles, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  addDays,
  formatDuration,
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
    settings,
    saveSettings,
    undoStack,
    redoStack,
    undo,
    redo,
    showToast
  } = useDaymarkStore()

  const [headlineDraft, setHeadlineDraft] = useState('')
  const [namingBusy, setNamingBusy] = useState(false)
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

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {/* Top Editorial Day Header */}
      <div
        className="shrink-0 px-6 pt-5 pb-4 border-b flex flex-wrap items-end justify-between gap-4"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-hairline)'
        }}
      >
        <div className="min-w-0 flex-1">
          {/* Date navigation row */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void selectDate(addDays(selectedDate, -1))}
              className="w-7 h-7 rounded-lg border flex items-center justify-center transition-colors hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)' }}
              title="Previous day (←)"
            >
              <ChevronLeft size={14} />
            </button>

            <h1 className="font-serif-editorial text-[29px] leading-none text-[var(--ink-primary)] px-1 flex items-baseline gap-2.5">
              <span>{dayAndMonth}</span>
              <span className="text-[20px] text-[var(--ink-tertiary)] font-normal">{yearLabel}</span>
            </h1>

            <button
              type="button"
              onClick={() => void selectDate(addDays(selectedDate, 1))}
              className="w-7 h-7 rounded-lg border flex items-center justify-center transition-colors hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)' }}
              title="Next day (→)"
            >
              <ChevronRight size={14} />
            </button>

            {!isToday && (
              <button
                type="button"
                onClick={() => void selectDate(todayKey)}
                className="ml-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Return to Today
              </button>
            )}
          </div>

          {/* Inline Editable Italic Daily Headline + Auto-Headline AI Button */}
          <div className="mt-2 flex items-center gap-2 max-w-[680px]">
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
              className="flex-1 min-w-0 bg-transparent font-italic-editorial text-[17.5px] text-[var(--ink-secondary)] focus:text-[var(--ink-primary)] outline-none selectable"
            />
            {settings.ai.enabled && (
              <button
                type="button"
                disabled={namingBusy}
                onClick={() => void handleAutoHeadline()}
                className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-medium transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-40 cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--accent-meridian)' }}
                title="Draft a headline for today with AI"
              >
                <Sparkles size={10.5} />
                <span>{namingBusy ? 'Drafting…' : 'AI Title'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Controls: Prominent AI Reflect CTA, Momentum Coverage, Zoom Density, Undo/Redo */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveView('review')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)'
            }}
            title="Open Editorial Reflection & AI Studio"
          >
            <Sparkles size={13} style={{ color: 'var(--accent-meridian)' }} />
            <span>AI Reflect</span>
          </button>
          <div className="text-right">
            <div className="font-mono-horology text-xs font-medium text-[var(--ink-primary)]">
              {formatDuration(loggedMinutes)} logged
            </div>
            <div className="mt-1 w-28 h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-muted)' }}>
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${coveragePct}%`, backgroundColor: 'var(--accent-meridian)' }}
              />
            </div>
          </div>

          <div
            className="flex items-center p-0.5 rounded-lg border text-[11px]"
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
                  className="px-2 py-1 rounded-md capitalize transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                    color: active ? 'var(--ink-primary)' : 'var(--ink-tertiary)',
                    boxShadow: active ? 'var(--shadow-subtle)' : 'none'
                  }}
                >
                  {d}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={() => void undo()}
              className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors disabled:opacity-25 hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={() => void redo()}
              className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors disabled:opacity-25 hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
              title="Redo (Ctrl+Shift+Z)"
            >
              <Redo2 size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Body: 24-Hour Timeline + Right Context Pane */}
      <div className="flex-1 flex min-h-0">
        <Timeline24h />

        {/* Right Pane: Interstitial Stream <-> Trace Inspector */}
        <section
          className="w-[348px] shrink-0 border-l flex flex-col min-h-0"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)'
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
