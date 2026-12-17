import { CornerDownLeft, RefreshCw, Sparkles, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { addDays, formatMin, formatShortDate, getNowMinutes } from '@shared/time'
import type { AIPlanMessage } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'

interface PlanChatTurn {
  id: number
  role: 'user' | 'assistant'
  content: string
  appliedCount?: number
  target?: 'plan' | 'actual'
  blockPreview?: string[]
}

const INITIAL_CHIPS = [
  'Plan the rest of my day with deep work & breathing breaks',
  '安排今天剩下的科研实验、课程学习和傍晚散步',
  'Give me a calm, low-pressure afternoon schedule'
]

const REFINE_CHIPS = [
  '把下午剩下的任务顺延 30 分钟',
  '下午太满，缩减强度并加一段 40 分钟散步',
  '把最需要专注的任务调到精力最好的时段',
  'Add a 30-minute midday rest & buffer breaks'
]

export function AIPlanPane() {
  const {
    day,
    todayKey,
    selectedDate,
    settings,
    applyAiPlanBlocks,
    importParsedTraces,
    clearUncompletedPlans,
    undoStack,
    undo,
    setActiveView
  } = useDaymarkStore()

  const [target, setTarget] = useState<'plan' | 'actual'>('plan')
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [threadsByDate, setThreadsByDate] = useState<Record<string, PlanChatTurn[]>>({})
  const endRef = useRef<HTMLDivElement>(null)

  const thread = threadsByDate[selectedDate] || []
  const pendingPlans = useMemo(
    () => (day?.plans || []).filter((p) => !p.completed),
    [day?.plans]
  )

  useEffect(() => {
    setError(null)
  }, [selectedDate, target])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [thread.length, busy])

  const appendTurns = (dateKey: string, turns: PlanChatTurn[]) => {
    setThreadsByDate((prev) => ({
      ...prev,
      [dateKey]: [...(prev[dateKey] || []), ...turns]
    }))
  }

  const handleSend = async (promptOverride?: string) => {
    const text = (promptOverride ?? input).trim()
    if (!text || busy) return
    if (!settings.ai.enabled) {
      setActiveView('settings')
      return
    }

    const activeDate = selectedDate
    const currentThread = threadsByDate[activeDate] || []
    const history: AIPlanMessage[] = currentThread.slice(-6).map((t) => ({
      role: t.role,
      content: t.content
    }))

    setInput('')
    setError(null)
    setBusy(true)
    appendTurns(activeDate, [{ id: Date.now(), role: 'user', content: text, target }])

    try {
      const [recentDays, existingDay] = await Promise.all([
        window.daymark.loadDaysRange(addDays(activeDate, -14), addDays(activeDate, -1)),
        day && day.date === activeDate ? Promise.resolve(day) : window.daymark.loadDay(activeDate)
      ])

      const nowMin = activeDate === todayKey ? getNowMinutes() : null
      const res = await window.daymark.refineDayPlanAI({
        date: activeDate,
        instruction: text,
        history,
        recentDays,
        existingDay,
        nowMin,
        target
      })

      if (res.blocks.length > 0) {
        if (target === 'plan') {
          await applyAiPlanBlocks(res.blocks, res.replaceUncompleted, activeDate)
        } else {
          await importParsedTraces(res.blocks, activeDate)
        }
      }

      appendTurns(activeDate, [
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: res.reply,
          appliedCount: res.blocks.length,
          target,
          blockPreview: res.blocks.map(
            (b) => `${formatMin(b.startMin)}–${formatMin(b.endMin)} · ${b.title}`
          )
        }
      ])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI provider.')
    } finally {
      setBusy(false)
    }
  }

  const quickChips = target === 'plan' ? (pendingPlans.length > 0 ? REFINE_CHIPS : INITIAL_CHIPS) : []

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Top Mode Strip + Pending Plan Controls */}
      <div
        className="px-4 pt-3 pb-2.5 border-b space-y-2 shrink-0"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div
          className="grid grid-cols-2 p-0.5 rounded-xl border text-[11px]"
          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
        >
          <button
            type="button"
            onClick={() => setTarget('plan')}
            className="py-1.5 rounded-lg font-medium transition-all cursor-pointer"
            style={{
              backgroundColor: target === 'plan' ? 'var(--bg-surface)' : 'transparent',
              color: target === 'plan' ? 'var(--ink-primary)' : 'var(--ink-secondary)',
              boxShadow: target === 'plan' ? 'var(--shadow-subtle)' : 'none'
            }}
          >
            Plan Schedule
          </button>
          <button
            type="button"
            onClick={() => setTarget('actual')}
            className="py-1.5 rounded-lg font-medium transition-all cursor-pointer"
            style={{
              backgroundColor: target === 'actual' ? 'var(--bg-surface)' : 'transparent',
              color: target === 'actual' ? 'var(--ink-primary)' : 'var(--ink-secondary)',
              boxShadow: target === 'actual' ? 'var(--shadow-subtle)' : 'none'
            }}
          >
            Backfill Past
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[10.5px]">
          <span className="font-mono-horology text-[var(--ink-tertiary)] truncate">
            {target === 'plan'
              ? `${formatShortDate(selectedDate)} · ${pendingPlans.length} pending plan${pendingPlans.length === 1 ? '' : 's'}`
              : `${formatShortDate(selectedDate)} · Logs into Actual`}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {undoStack.length > 0 && (
              <button
                type="button"
                onClick={() => void undo()}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)' }}
                title="Undo last schedule update (Ctrl+Z)"
              >
                <Undo2 size={10} />
                <span>Undo</span>
              </button>
            )}
            {target === 'plan' && pendingPlans.length > 0 && (
              <button
                type="button"
                onClick={() => void clearUncompletedPlans(selectedDate)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] text-[var(--ink-secondary)] hover:text-[var(--accent-meridian)] hover:bg-[var(--accent-meridian-soft)] cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)' }}
                title="Clear all unstarted Plan blocks"
              >
                <Trash2 size={10} />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Conversation / Guidance Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3">
        {!settings.ai.enabled ? (
          <div
            className="p-4 rounded-2xl border space-y-3 text-center my-4"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
          >
            <div
              className="w-9 h-9 rounded-full mx-auto flex items-center justify-center border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--accent-meridian)'
              }}
            >
              <Sparkles size={15} />
            </div>
            <div className="space-y-1">
              <p className="font-serif-editorial text-[19px] text-[var(--ink-primary)]">
                AI Schedule Architect
              </p>
              <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                Connect DeepSeek, Ollama, OpenAI, or Gemini in Settings to draft and refine your entire Plan column conversationally.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('settings')}
              className="px-4 py-2 rounded-xl text-xs font-medium cursor-pointer"
              style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
            >
              Configure AI in Settings
            </button>
          </div>
        ) : thread.length === 0 ? (
          <div className="space-y-3.5 py-2">
            <div
              className="p-3.5 rounded-2xl border space-y-1.5"
              style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-primary)]">
                <Sparkles size={12.5} style={{ color: 'var(--accent-meridian)' }} />
                <span>
                  {target === 'plan'
                    ? 'Blueprint straight into Plan'
                    : 'Parse past hours into Actual'}
                </span>
              </div>
              <p className="text-[11.5px] leading-relaxed text-[var(--ink-secondary)]">
                {target === 'plan'
                  ? 'Tell me your goals, fixed meetings, or energy level (English or 中文). I’ll place breathable blocks with exact sub-categories right into your Plan lane—refine anytime by replying below, and press ▶ Start whenever you actually begin.'
                  : 'Write casually about hours you already spent (e.g., “9:00-11:30 ROS2 lab, then 35m walk”) to log them cleanly into Actual.'}
              </p>
            </div>

            {quickChips.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-mono-horology text-[9.5px] uppercase tracking-[0.1em] text-[var(--ink-tertiary)] px-0.5">
                  {pendingPlans.length > 0 ? 'Quick Refinements' : 'Try Asking'}
                </div>
                <div className="flex flex-col gap-1.5">
                  {quickChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSend(chip)}
                      className="text-left px-3 py-2 rounded-xl border text-[11.5px] leading-snug text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer disabled:opacity-40"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)'
                      }}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {thread.map((turn) => (
              <div
                key={turn.id}
                className={`rounded-2xl border px-3.5 py-2.5 text-[12px] leading-relaxed selectable ${
                  turn.role === 'user' ? 'ml-5' : 'mr-2 space-y-2'
                }`}
                style={{
                  backgroundColor:
                    turn.role === 'user' ? 'var(--bg-surface)' : 'var(--bg-elevated)',
                  borderColor:
                    turn.role === 'user' ? 'var(--border-strong)' : 'var(--border-hairline)',
                  color: 'var(--ink-primary)'
                }}
              >
                <p className="whitespace-pre-line">{turn.content}</p>
                {turn.role === 'assistant' && turn.blockPreview && turn.blockPreview.length > 0 && (
                  <div
                    className="pt-2 border-t space-y-1"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="font-mono-horology text-[9.5px] uppercase tracking-[0.08em] text-[var(--accent-meridian)]">
                      Applied {turn.appliedCount} block{turn.appliedCount === 1 ? '' : 's'} →{' '}
                      {turn.target === 'actual' ? 'Actual' : 'Plan'}
                    </div>
                    <div className="space-y-0.5">
                      {turn.blockPreview.map((line, i) => (
                        <div
                          key={i}
                          className="font-mono-horology text-[10px] text-[var(--ink-secondary)] truncate"
                        >
                          {line}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {busy && (
              <div
                className="mr-2 px-3.5 py-2.5 rounded-2xl border flex items-center gap-2 text-xs text-[var(--ink-secondary)]"
                style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
              >
                <RefreshCw size={12.5} className="animate-spin" style={{ color: 'var(--accent-meridian)' }} />
                <span>
                  {target === 'plan' ? 'Refining your Plan schedule…' : 'Parsing your log into Actual…'}
                </span>
              </div>
            )}

            {/* Compact follow-up refinement chips after first turn */}
            {!busy && target === 'plan' && pendingPlans.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {REFINE_CHIPS.slice(0, 3).map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => void handleSend(chip)}
                    className="px-2.5 py-1 rounded-full border text-[10.5px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {error && (
          <div
            className="px-3.5 py-2.5 rounded-xl border text-[11.5px] leading-relaxed selectable"
            style={{
              borderColor: 'rgba(223, 139, 98, 0.45)',
              backgroundColor: 'var(--accent-meridian-soft)',
              color: 'var(--ink-primary)'
            }}
          >
            {error}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Bottom Conversational Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void handleSend()
        }}
        className="p-3.5 border-t space-y-2 shrink-0"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
      >
        <div
          className="rounded-xl border p-2.5 focus-within:border-[var(--border-strong)] transition-colors space-y-2"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void handleSend()
              }
            }}
            rows={3}
            disabled={!settings.ai.enabled || busy}
            placeholder={
              target === 'plan'
                ? pendingPlans.length > 0
                  ? 'Refine your plan... e.g. 把下午实验移到 19:00，下午留 1 小时散步'
                  : 'Describe what you want to accomplish & any fixed times (English or 中文)...'
                : 'Describe missed past hours... e.g. 9:00-11:30 ROS2 lab, 12:00 lunch...'
            }
            className="w-full bg-transparent text-[12.5px] leading-relaxed outline-none resize-none selectable disabled:opacity-50"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-horology text-[9.5px] text-[var(--ink-tertiary)]">
              Enter to apply · Shift+Enter newline
            </span>
            <button
              type="submit"
              disabled={!settings.ai.enabled || !input.trim() || busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium transition-opacity disabled:opacity-35 cursor-pointer"
              style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
            >
              <Sparkles size={11.5} />
              <span>{target === 'plan' ? (pendingPlans.length > 0 ? 'Refine Plan' : 'Apply Plan') : 'Parse to Actual'}</span>
              <CornerDownLeft size={11} />
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
