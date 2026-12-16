import { Camera, CornerDownLeft, Play, Sparkles, Square } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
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
    goals,
    settings,
    selectedTraceId,
    selectTrace,
    submitStreamLine,
    updateTrace,
    importParsedTraces,
    stopOngoingTrace,
    setActiveView,
    showToast
  } = useDaymarkStore()

  const [input, setInput] = useState('')
  const [fallbackCatId, setFallbackCatId] = useState<string>(categories[0]?.id || 'craft')
  const [fallbackSubId, setFallbackSubId] = useState<string | null>(null)
  const [nowMin, setNowMin] = useState(() => getNowMinutes())
  const [quickNote, setQuickNote] = useState('')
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
      setFallbackSubId(null)
    }
  }, [categories, fallbackCatId])

  const isToday = selectedDate === toDateKey()
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const selectedCat = catMap.get(fallbackCatId) || categories[0]
  const traces = day?.traces || []
  const ongoing = isToday ? traces.find((t) => t.isOngoing) : undefined
  const ongoingElapsed = ongoing ? Math.max(1, nowMin - ongoing.startMin) : 0

  // Map subCategory -> parent category for 1-click Horizon Quick-Start chips
  const subToCat = useMemo(() => {
    const m = new Map<string, string>()
    for (const c of categories) {
      for (const s of c.subCategories) m.set(s.id, c.id)
    }
    return m
  }, [categories])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return
    await submitStreamLine(input.trim(), fallbackCatId, fallbackSubId)
    setInput('')
    setTimeout(() => listEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60)
  }

  const handleStartHorizon = async (goalTitle: string, catId: string, subId: string | null) => {
    await submitStreamLine(goalTitle, catId, subId)
    setTimeout(() => listEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60)
  }

  const handleAppendLiveNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ongoing || !quickNote.trim()) return
    const nextNote = ongoing.note?.trim()
      ? `${ongoing.note.trim()}\n${quickNote.trim()}`
      : quickNote.trim()
    await updateTrace(ongoing.id, { note: nextNote }, false, selectedDate)
    setQuickNote('')
    showToast('Added field note to active trace')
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
      {/* ─── WORK-ALONGSIDE LIVE SESSION OR 1-CLICK HORIZON START ────────── */}
      <div className="px-4 pt-3 space-y-2.5">
        {ongoing ? (
          <div
            className="p-3.5 rounded-xl border space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-mono-horology uppercase tracking-[0.08em] text-[var(--accent-meridian)]">
                  <span
                    className="w-1.5 h-1.5 rounded-full animate-pulse-gentle"
                    style={{ backgroundColor: 'var(--accent-meridian)' }}
                  />
                  <span>
                    Active · {formatMin(ongoing.startMin)} ({formatDuration(ongoingElapsed)})
                  </span>
                </div>
                <div className="text-[13.5px] font-medium truncate text-[var(--ink-primary)] mt-0.5">
                  {ongoing.title}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {ongoingElapsed > 20 && (
                  <button
                    type="button"
                    onClick={() => void stopOngoingTrace(15)}
                    className="px-2 py-1 rounded-lg text-[10.5px] font-mono-horology border hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
                    style={{ borderColor: 'var(--border-hairline)' }}
                    title="Stepped away ~15m ago? Close this trace 15 minutes earlier"
                  >
                    -15m
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void stopOngoingTrace(0)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
                  style={{
                    borderColor: 'var(--border-strong)',
                    color: 'var(--ink-primary)'
                  }}
                >
                  <Square size={9.5} />
                  <span>Finish</span>
                </button>
              </div>
            </div>

            {/* Live Mid-Work Field Note Input */}
            <form onSubmit={(e) => void handleAppendLiveNote(e)} className="flex items-center gap-1.5">
              <input
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
                placeholder="Jot a quick note while working (Enter to append)..."
                className="flex-1 px-2.5 py-1.5 rounded-lg border text-[11.5px] outline-none selectable"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              />
            </form>
          </div>
        ) : (
          isToday &&
          goals.length > 0 && (
            <div
              className="p-3 rounded-xl border space-y-2"
              style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="font-mono-horology text-[9.5px] uppercase tracking-[0.1em] text-[var(--ink-tertiary)]">
                Begin Working · 1-Click Start
              </div>
              <div className="flex flex-wrap gap-1.5">
                {goals.slice(0, 4).map((g) => {
                  const subId = g.subCategoryIds?.[0] || null
                  const catId = (subId && subToCat.get(subId)) || g.categoryIds[0] || 'craft'
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => void handleStartHorizon(g.title, catId, subId)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: hexToRgba(g.color, 0.42),
                        color: 'var(--ink-primary)'
                      }}
                      title="Click to start tracking right now (auto-tagged to this Horizon's sub-category)"
                    >
                      <Play size={9.5} fill={g.color} stroke={g.color} />
                      <span className="truncate max-w-[140px]">{g.title}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        )}

        {/* Prominent AI Backfill Toggle */}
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
          className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl border text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
          style={{
            backgroundColor: backfillOpen ? 'var(--accent-meridian-soft)' : 'var(--bg-elevated)',
            borderColor: backfillOpen ? 'var(--accent-meridian)' : 'var(--border-hairline)',
            color: 'var(--ink-secondary)'
          }}
        >
          <span className="flex items-center gap-2">
            <Sparkles size={12} style={{ color: 'var(--accent-meridian)' }} />
            <span>AI Backfill · Parse missed hours</span>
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
              placeholder="Write casually (English or 中文), e.g. 9:00-11:30 ROS2 lab, then 30m walk..."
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

      {/* Chronological Interstitial Stream */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1.5">
        {traces.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-5 py-8">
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
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)] max-w-[230px]">
              Tap a Horizon chip above as you begin working, write one line below, or drag on the 24-hour rail.
            </p>
          </div>
        ) : (
          traces.map((t) => {
            const cat = catMap.get(t.categoryId) || categories[0]
            const sub = cat?.subCategories.find((s) => s.id === t.subCategoryId)
            const end = getEffectiveEndMin(t, isToday, nowMin)
            const dur = Math.max(5, end - t.startMin)
            const active = selectedTraceId === t.id

            return (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTrace(t.id)}
                className="w-full text-left px-3 py-2 rounded-xl border transition-all cursor-pointer group"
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
                      <span className="font-mono-horology text-[10.5px] text-[var(--ink-tertiary)]">
                        {formatMin(t.startMin)} – {t.isOngoing && isToday ? 'now' : formatMin(end)}
                      </span>
                      <span className="font-mono-horology text-[10.5px] text-[var(--ink-secondary)]">
                        {formatDuration(dur)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span className="text-[12.5px] font-medium text-[var(--ink-primary)] truncate">
                        {t.title}
                      </span>
                      {sub && (
                        <span className="text-[10px] text-[var(--ink-tertiary)] shrink-0">
                          · {sub.name}
                        </span>
                      )}
                      {t.attachments.length > 0 && (
                        <Camera size={10.5} className="shrink-0 text-[var(--ink-tertiary)]" />
                      )}
                    </div>
                    {t.note?.trim() && (
                      <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)] line-clamp-2 leading-relaxed">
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

      {/* Bottom 1-Line Interstitial Composer with Inline Sub-Category Pills */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="p-3.5 border-t space-y-2"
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
                ? 'Start or switch to... e.g. ROS2 Navigation Lab'
                : 'Add trace... e.g. @14:00-15:30 Walk #vitality'
            }
            className="flex-1 bg-transparent text-[12.5px] outline-none selectable"
          />
          <button
            type="submit"
            disabled={!input.trim()}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-opacity disabled:opacity-30 cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--ink-primary)',
              color: 'var(--bg-surface)'
            }}
            title="Start / log trace (Enter)"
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
                onClick={() => {
                  setFallbackCatId(cat.id)
                  setFallbackSubId(null)
                }}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] border transition-all cursor-pointer"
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

        {/* Inline Sub-Category Selector for Selected Category */}
        {selectedCat && selectedCat.subCategories.length > 0 && (
          <div className="flex items-center gap-1 flex-wrap">
            {selectedCat.subCategories.map((sub) => {
              const active = fallbackSubId === sub.id
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setFallbackSubId(active ? null : sub.id)}
                  className="px-2 py-0.5 rounded-md text-[10px] border transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--ink-primary)' : 'transparent',
                    borderColor: active ? 'var(--ink-primary)' : 'var(--border-hairline)',
                    color: active ? 'var(--bg-surface)' : 'var(--ink-tertiary)'
                  }}
                >
                  {sub.name}
                </button>
              )
            })}
          </div>
        )}
      </form>
    </div>
  )
}
