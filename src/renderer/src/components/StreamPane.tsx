import { Camera, CornerDownLeft, Sparkles, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  formatDuration,
  formatMin,
  getEffectiveEndMin,
  getNowMinutes,
  hexToRgba,
  toDateKey
} from '@shared/time'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { CategoryIcon } from './CategoryIcon'

export function StreamPane() {
  const {
    day,
    selectedDate,
    categories,
    settings,
    selectedTraceId,
    selectTrace,
    submitStreamLine,
    importParsedTraces,
    stopOngoingTrace,
    setActiveView,
    showToast
  } = useDaymarkStore()

  const [input, setInput] = useState('')
  const [fallbackCatId, setFallbackCatId] = useState<string>(categories[0]?.id || 'craft')
  const [nowMin, setNowMin] = useState(() => getNowMinutes())
  const [backfillOpen, setBackfillOpen] = useState(false)
  const [backfillText, setBackfillText] = useState('')
  const [backfillBusy, setBackfillBusy] = useState(false)
  const listEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const id = setInterval(() => setNowMin(getNowMinutes()), 20000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.id === fallbackCatId)) {
      setFallbackCatId(categories[0].id)
    }
  }, [categories, fallbackCatId])

  const isToday = selectedDate === toDateKey()
  const catMap = new Map(categories.map((c) => [c.id, c]))
  const traces = day?.traces || []
  const ongoing = isToday ? traces.find((t) => t.isOngoing) : undefined

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return
    await submitStreamLine(input.trim(), fallbackCatId)
    setInput('')
    setTimeout(() => listEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60)
  }

  const handleAiBackfill = async () => {
    if (!backfillText.trim() || backfillBusy) return
    setBackfillBusy(true)
    try {
      const drafts = await window.daymark.parseNaturalLogAI(backfillText.trim(), selectedDate)
      if (drafts.length === 0) {
        showToast('Could not detect time ranges in that note')
      } else {
        await importParsedTraces(drafts)
        setBackfillText('')
        setBackfillOpen(false)
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI backfill failed')
    } finally {
      setBackfillBusy(false)
    }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Prominent AI Paragraph Backfill Trigger at Top of Stream */}
      <div className="px-4 pt-3 space-y-2">
        <button
          type="button"
          onClick={() => {
            if (!settings.ai.enabled) {
              setActiveView('settings')
              showToast('Enable DeepSeek / AI in Settings to use AI Backfill')
              return
            }
            setBackfillOpen((o) => !o)
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-medium transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
          style={{
            backgroundColor: backfillOpen ? 'var(--accent-meridian-soft)' : 'var(--bg-elevated)',
            borderColor: backfillOpen ? 'var(--accent-meridian)' : 'var(--border-hairline)',
            color: 'var(--ink-primary)'
          }}
        >
          <span className="flex items-center gap-2">
            <Sparkles size={13} style={{ color: 'var(--accent-meridian)' }} />
            <span>AI Backfill · Describe hours in plain words</span>
          </span>
          <span className="font-mono-horology text-[10px] text-[var(--ink-tertiary)]">
            {settings.ai.enabled ? (backfillOpen ? 'Close' : 'Open') : 'Setup'}
          </span>
        </button>

        {settings.ai.enabled && backfillOpen && (
          <div
            className="p-3 rounded-xl border space-y-2.5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
          >
            <textarea
              value={backfillText}
              onChange={(e) => setBackfillText(e.target.value)}
              rows={3}
              placeholder="Write casually (English or 中文), e.g. 9:00-11:30 ROS2 lab, then 30m walk, lunch until 13:00..."
              className="w-full bg-transparent text-xs outline-none resize-none selectable leading-relaxed"
              autoFocus
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setBackfillOpen(false)}
                className="px-2.5 py-1 text-[11px] text-[var(--ink-secondary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!backfillText.trim() || backfillBusy}
                onClick={() => void handleAiBackfill()}
                className="px-3.5 py-1.5 rounded-lg text-[11.5px] font-medium disabled:opacity-40 cursor-pointer"
                style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
              >
                {backfillBusy ? 'Parsing…' : 'Parse into Timeline'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live Ongoing Highlight Banner */}
      {ongoing && (
        <div
          className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)'
          }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider font-medium text-[var(--accent-meridian)]">
              <span
                className="w-1.5 h-1.5 rounded-full animate-pulse-gentle"
                style={{ backgroundColor: 'var(--accent-meridian)' }}
              />
              <span>In Progress · since {formatMin(ongoing.startMin)}</span>
            </div>
            <div className="text-[13px] font-medium truncate text-[var(--ink-primary)] mt-0.5">
              {ongoing.title}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void stopOngoingTrace()}
            className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
            style={{
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)'
            }}
          >
            <Square size={10} />
            <span>Finish</span>
          </button>
        </div>
      )}

      {/* Chronological Interstitial Stream */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1.5">
        {traces.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-5 py-10">
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center mb-3 border"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--accent-meridian)'
              }}
            >
              <CategoryIcon name="Sun" size={16} />
            </div>
            <p className="font-serif-editorial text-[20px] text-[var(--ink-primary)]">
              A quiet page awaits
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)] max-w-[240px]">
              Begin anywhere. Write one line below when you turn to something new, or drag directly on the 24-hour rail.
            </p>
          </div>
        ) : (
          traces.map((t) => {
            const cat = catMap.get(t.categoryId) || categories[0]
            const end = getEffectiveEndMin(t, isToday, nowMin)
            const dur = Math.max(5, end - t.startMin)
            const active = selectedTraceId === t.id

            return (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTrace(t.id)}
                className="w-full text-left px-3 py-2.5 rounded-xl border transition-all cursor-pointer group"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  borderColor: active ? 'var(--border-strong)' : 'transparent',
                  boxShadow: active ? 'var(--shadow-subtle)' : 'none'
                }}
              >
                <div className="flex items-start gap-2.5">
                  <div className="pt-1 flex flex-col items-center shrink-0">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: cat?.color || '#4F6D8A' }}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-horology text-[11px] text-[var(--ink-tertiary)]">
                        {formatMin(t.startMin)} – {t.isOngoing && isToday ? 'now' : formatMin(end)}
                      </span>
                      <span className="font-mono-horology text-[10.5px] text-[var(--ink-secondary)]">
                        {formatDuration(dur)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span className="text-[13px] font-medium text-[var(--ink-primary)] truncate">
                        {t.title}
                      </span>
                      {t.attachments.length > 0 && (
                        <Camera size={11} className="shrink-0 text-[var(--ink-tertiary)]" />
                      )}
                    </div>
                    {t.note?.trim() && (
                      <p className="mt-0.5 text-[11.5px] text-[var(--ink-secondary)] line-clamp-2 leading-relaxed">
                        {t.note}
                      </p>
                    )}
                  </div>
                </div>
              </button>
            )
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Bottom 1-Line Interstitial Composer */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="p-3.5 border-t space-y-2.5"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)'
        }}
      >
        <div
          className="flex items-center gap-2 px-3 py-2 rounded-xl border focus-within:border-[var(--border-strong)] transition-colors"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)'
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isToday
                ? 'Switch to... e.g. Reading essays #mind'
                : 'Add trace... e.g. @14:00-15:30 Walk #vitality'
            }
            className="flex-1 bg-transparent text-[13px] outline-none selectable"
          />
          <button
            type="submit"
            disabled={!input.trim()}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-opacity disabled:opacity-30 cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--ink-primary)',
              color: 'var(--bg-surface)'
            }}
            title="Log trace (Enter)"
          >
            <CornerDownLeft size={13} />
          </button>
        </div>

        {/* Category Mineral Selector Chips */}
        <div className="flex items-center gap-1 flex-wrap">
          {categories.map((cat) => {
            const active = fallbackCatId === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setFallbackCatId(cat.id)}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] border transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? hexToRgba(cat.color, 0.16) : 'transparent',
                  borderColor: active ? cat.color : 'var(--border-hairline)',
                  color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: cat.color }} />
                <span>{cat.name}</span>
              </button>
            )
          })}
        </div>

        <p className="font-mono-horology text-[10px] text-[var(--ink-tertiary)] whitespace-nowrap overflow-hidden text-ellipsis">
          <span className="opacity-85">#cat</span> · <span className="opacity-85">@14:15</span> ·{' '}
          <span className="opacity-85">@09:00-10:30</span>
        </p>
      </form>
    </div>
  )
}
