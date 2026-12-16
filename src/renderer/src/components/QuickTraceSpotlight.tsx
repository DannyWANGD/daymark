import { CornerDownLeft, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatDuration, getNowMinutes, hexToRgba, toDateKey } from '@shared/time'
import type { Category, DayRecord } from '@shared/types'
import { CategoryIcon, DaymarkEmblem } from './CategoryIcon'

export function QuickTraceSpotlight() {
  const [input, setInput] = useState('')
  const [categories, setCategories] = useState<Category[]>([])
  const [selectedCatId, setSelectedCatId] = useState<string>('craft')
  const [todayRecord, setTodayRecord] = useState<DayRecord | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const refresh = async (): Promise<void> => {
    const b = await window.daymark.getBootstrap()
    document.documentElement.setAttribute('data-theme', b.settings.theme)
    document.documentElement.setAttribute('data-font', b.settings.fontPreset || 'editorial')
    setCategories(b.categories)
    if (b.categories.length > 0 && !b.categories.some((c) => c.id === selectedCatId)) {
      setSelectedCatId(b.categories[0].id)
    }
    if (b.vaultPath) {
      const day = await window.daymark.loadDay(toDateKey())
      setTodayRecord(day)
    }
    setTimeout(() => inputRef.current?.focus(), 30)
  }

  useEffect(() => {
    document.body.style.background = 'transparent'
    document.documentElement.style.background = 'transparent'
    void refresh()
    const off = window.daymark.onVaultChanged(() => {
      void refresh()
    })
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void window.daymark.hideQuickTrace()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      off()
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const ongoing = todayRecord?.traces.find((t) => t.isOngoing)
  const ongoingElapsed = ongoing ? Math.max(1, getNowMinutes() - ongoing.startMin) : 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || submitting) return
    setSubmitting(true)
    try {
      await window.daymark.submitQuickTrace(input.trim(), selectedCatId)
      setInput('')
      await window.daymark.hideQuickTrace()
    } finally {
      setSubmitting(false)
    }
  }

  const handleStopOngoing = async () => {
    await window.daymark.stopOngoingTrace()
    await window.daymark.hideQuickTrace()
  }

  return (
    <div className="w-full h-full p-3 flex items-center justify-center bg-transparent">
      <div
        className="w-full rounded-2xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)'
        }}
      >
        {/* Top live status strip */}
        <div
          className="px-4 py-2.5 flex items-center justify-between border-b"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)'
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <DaymarkEmblem size={16} />
            {ongoing ? (
              <span className="text-xs text-[var(--ink-secondary)] truncate">
                Ongoing:{' '}
                <strong className="font-medium text-[var(--ink-primary)]">{ongoing.title}</strong>{' '}
                <span className="font-mono-horology text-[11px]">({formatDuration(ongoingElapsed)})</span>
              </span>
            ) : (
              <span className="text-xs text-[var(--ink-secondary)]">
                Quick Trace — mark what you are turning to now
              </span>
            )}
          </div>
          {ongoing && (
            <button
              type="button"
              onClick={() => void handleStopOngoing()}
              className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <Square size={10} strokeWidth={2} />
              <span>Finish</span>
            </button>
          )}
        </div>

        {/* Single-line input */}
        <form onSubmit={(e) => void handleSubmit(e)} className="px-4 pt-3.5 pb-3">
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="What are you stepping into? e.g. Afternoon walk #vitality"
              className="w-full bg-transparent text-[15px] outline-none selectable"
              autoFocus
            />
            <button
              type="submit"
              disabled={!input.trim() || submitting}
              className="shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-opacity disabled:opacity-35 cursor-pointer"
              style={{
                backgroundColor: 'var(--ink-primary)',
                color: 'var(--bg-surface)'
              }}
            >
              <span>Mark</span>
              <CornerDownLeft size={12} />
            </button>
          </div>

          {/* Category mineral chips */}
          <div className="mt-3 pt-2.5 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="flex items-center gap-1.5 flex-wrap">
              {categories.map((cat) => {
                const active = selectedCatId === cat.id
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCatId(cat.id)}
                    className="flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] transition-all cursor-pointer border"
                    style={{
                      backgroundColor: active ? hexToRgba(cat.color, 0.16) : 'transparent',
                      borderColor: active ? cat.color : 'var(--border-hairline)',
                      color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                    }}
                  >
                    <CategoryIcon name={cat.icon} size={11} style={{ color: cat.color }} />
                    <span>{cat.name}</span>
                  </button>
                )
              })}
            </div>
            <span className="font-mono-horology text-[10px] text-[var(--ink-tertiary)] shrink-0">
              ESC to close
            </span>
          </div>
        </form>
      </div>
    </div>
  )
}
