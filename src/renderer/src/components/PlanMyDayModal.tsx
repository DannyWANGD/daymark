import { Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { addDays, formatEditorialDate } from '@shared/time'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'

export function PlanMyDayModal() {
  const {
    planModalOpen,
    setPlanModalOpen,
    selectedDate,
    day,
    settings,
    importPlanDrafts,
    setActiveView,
    showToast
  } = useDaymarkStore()

  const [intentions, setIntentions] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!planModalOpen) return null

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!intentions.trim() || busy) return
    if (!settings.ai.enabled) {
      setPlanModalOpen(false)
      setActiveView('settings')
      showToast('Enable DeepSeek / AI in Settings to use Plan My Day')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const recentDays = await window.daymark.loadDaysRange(
        addDays(selectedDate, -14),
        addDays(selectedDate, -1)
      )
      const existing = day || (await window.daymark.loadDay(selectedDate))
      const drafts = await window.daymark.planMyDayAI(
        selectedDate,
        intentions.trim(),
        recentDays,
        existing
      )
      if (drafts.length === 0) {
        setError('Could not generate valid time blocks. Try adding 2–4 specific intentions.')
      } else {
        await importPlanDrafts(drafts, selectedDate)
        setIntentions('')
        setPlanModalOpen(false)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate day plan.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      onClick={() => setPlanModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[540px] rounded-2xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)'
        }}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2">
            <Sparkles size={15} style={{ color: 'var(--accent-meridian)' }} />
            <h2 className="font-serif-editorial text-[21px] leading-none text-[var(--ink-primary)]">
              Gentle Plan My Day
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setPlanModalOpen(false)}
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        <form onSubmit={(e) => void handleGenerate(e)} className="p-5 space-y-4">
          <div className="text-xs leading-relaxed text-[var(--ink-secondary)]">
            Drafting a gentle, breathable plan for{' '}
            <strong className="font-medium text-[var(--ink-primary)]">
              {formatEditorialDate(selectedDate)}
            </strong>
            . AI reads your past 14-day circadian energy peak so demanding craft lands when you feel sharpest—with room to breathe.
          </div>

          <textarea
            value={intentions}
            onChange={(e) => setIntentions(e.target.value)}
            rows={4}
            placeholder="Share 2–4 things you hope to touch today (English or 中文), e.g. Finish ROS2 navigation assignment (2.5h), go for a 40-minute walk, read 20 pages before bed..."
            className="w-full p-3.5 rounded-xl border text-[13px] leading-relaxed outline-none resize-none selectable focus:border-[var(--border-strong)]"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
            autoFocus
          />

          {error && (
            <div className="p-3 rounded-xl border text-xs border-[#DF8B62]/40 bg-[#DF8B62]/10 text-[var(--ink-primary)]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <span className="font-mono-horology text-[10.5px] text-[var(--ink-tertiary)]">
              Places gentle blocks in the Plan lane (S)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPlanModalOpen(false)}
                className="px-3.5 py-2 rounded-xl text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!intentions.trim() || busy}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium disabled:opacity-40 cursor-pointer"
                style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
              >
                <Sparkles size={12.5} />
                <span>{busy ? 'Composing plan…' : 'Draft Plan Blocks'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
