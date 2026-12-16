import { CornerDownLeft, Play, Square } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDuration, getNowMinutes, hexToRgba, toDateKey } from '@shared/time'
import type { Category, DayRecord, HorizonGoal } from '@shared/types'
import { CategoryIcon, DaymarkEmblem } from './CategoryIcon'

export function QuickTraceSpotlight() {
  const [input, setInput] = useState('')
  const [categories, setCategories] = useState<Category[]>([])
  const [goals, setGoals] = useState<HorizonGoal[]>([])
  const [selectedCatId, setSelectedCatId] = useState<string>('craft')
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null)
  const [todayRecord, setTodayRecord] = useState<DayRecord | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const refresh = async (): Promise<void> => {
    const b = await window.daymark.getBootstrap()
    document.documentElement.setAttribute('data-theme', b.settings.theme)
    document.documentElement.setAttribute('data-font', b.settings.fontPreset || 'editorial')
    setCategories(b.categories)
    setGoals(b.goals || [])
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

  const subToCat = useMemo(() => {
    const m = new Map<string, string>()
    for (const c of categories) {
      for (const s of c.subCategories) m.set(s.id, c.id)
    }
    return m
  }, [categories])

  const ongoing = todayRecord?.traces.find((t) => t.isOngoing)
  const ongoingElapsed = ongoing ? Math.max(1, getNowMinutes() - ongoing.startMin) : 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || submitting) return
    setSubmitting(true)
    try {
      await window.daymark.submitQuickTrace(input.trim(), selectedCatId, selectedSubId)
      setInput('')
      await window.daymark.hideQuickTrace()
    } finally {
      setSubmitting(false)
    }
  }

  const handleQuickStartGoal = async (g: HorizonGoal) => {
    if (submitting) return
    setSubmitting(true)
    try {
      const subId = g.subCategoryIds?.[0] || null
      const catId = (subId && subToCat.get(subId)) || g.categoryIds[0] || selectedCatId
      await window.daymark.submitQuickTrace(g.title, catId, subId)
      await window.daymark.hideQuickTrace()
    } finally {
      setSubmitting(false)
    }
  }

  const handleStopOngoing = async (offsetMin = 0) => {
    await window.daymark.stopOngoingTrace(offsetMin)
    await window.daymark.hideQuickTrace()
  }

  return (
    <div className="w-full h-full p-2.5 flex items-center justify-center bg-transparent">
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
          className="px-4 py-2 flex items-center justify-between border-b gap-2"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)'
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <DaymarkEmblem size={15} />
            {ongoing ? (
              <span className="text-xs text-[var(--ink-secondary)] truncate">
                Active:{' '}
                <strong className="font-medium text-[var(--ink-primary)]">{ongoing.title}</strong>{' '}
                <span className="font-mono-horology text-[11px]">({formatDuration(ongoingElapsed)})</span>
              </span>
            ) : (
              <span className="text-xs text-[var(--ink-secondary)]">
                Quick Trace — begin working or switch tasks
              </span>
            )}
          </div>
          {ongoing && (
            <div className="flex items-center gap-1 shrink-0">
              {ongoingElapsed > 20 && (
                <button
                  type="button"
                  onClick={() => void handleStopOngoing(15)}
                  className="px-1.5 py-0.5 rounded-md font-mono-horology text-[10px] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  -15m
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleStopOngoing(0)}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <Square size={9.5} strokeWidth={2} />
                <span>Finish</span>
              </button>
            </div>
          )}
        </div>

        {/* Input & 1-Click Horizon Start */}
        <form onSubmit={(e) => void handleSubmit(e)} className="px-4 pt-3 pb-2.5 space-y-2.5">
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Beginning now... e.g. ROS2 Navigation Lab"
              className="w-full bg-transparent text-[14.5px] outline-none selectable"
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
              <span>Start</span>
              <CornerDownLeft size={12} />
            </button>
          </div>

          {/* 1-Click Horizon Quick-Start Row */}
          {goals.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {goals.slice(0, 3).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => void handleQuickStartGoal(g)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
                  style={{ borderColor: hexToRgba(g.color, 0.45), color: 'var(--ink-primary)' }}
                >
                  <Play size={8.5} fill={g.color} stroke={g.color} />
                  <span>{g.title}</span>
                </button>
              ))}
            </div>
          )}

          {/* Category mineral chips */}
          <div
            className="pt-2 border-t flex items-center justify-between gap-2"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-1 flex-wrap">
              {categories.map((cat) => {
                const active = selectedCatId === cat.id
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCatId(cat.id)
                      setSelectedSubId(null)
                    }}
                    className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] transition-all cursor-pointer border"
                    style={{
                      backgroundColor: active ? hexToRgba(cat.color, 0.16) : 'transparent',
                      borderColor: active ? cat.color : 'var(--border-hairline)',
                      color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                    }}
                  >
                    <CategoryIcon name={cat.icon} size={10} style={{ color: cat.color }} />
                    <span>{cat.name}</span>
                  </button>
                )
              })}
            </div>
            <span className="font-mono-horology text-[9.5px] text-[var(--ink-tertiary)] shrink-0">
              ESC
            </span>
          </div>
        </form>
      </div>
    </div>
  )
}
