import { Plus, Target, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { MINERAL_PALETTE } from '@shared/defaults'
import { addDays, createId, formatDuration, getWeekDates, hexToRgba, toDateKey } from '@shared/time'
import type { DayRecord, HorizonGoal, HorizonPeriod } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'

const PERIOD_LABELS: Record<HorizonPeriod, string> = {
  week: 'This Week',
  month: 'This Month',
  year: 'This Year'
}

export function HorizonsView() {
  const { goals, saveGoals, categories, revision } = useDaymarkStore()
  const [drafts, setDrafts] = useState<HorizonGoal[]>(goals)
  const [yearDays, setYearDays] = useState<DayRecord[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)

  const todayKey = toDateKey()
  const currentYear = Number(todayKey.slice(0, 4))
  const currentMonthPrefix = todayKey.slice(0, 7)
  const weekSet = useMemo(() => new Set(getWeekDates(todayKey)), [todayKey])

  useEffect(() => {
    setDrafts(goals)
  }, [goals])

  useEffect(() => {
    let active = true
    void window.daymark.loadYearDays(currentYear).then((days) => {
      if (active) setYearDays(days)
    })
    return () => {
      active = false
    }
  }, [currentYear, revision])

  const commit = async (next: HorizonGoal[]) => {
    setDrafts(next)
    await saveGoals(next)
  }

  const addHorizon = () => {
    const color = MINERAL_PALETTE[drafts.length % MINERAL_PALETTE.length].hex
    const created: HorizonGoal = {
      id: createId('goal'),
      title: 'New Horizon',
      subtitle: 'Steady, unhurried investment of attention',
      targetHours: 10,
      period: 'week',
      categoryIds: [categories[0]?.id || 'craft'],
      color,
      createdAt: new Date().toISOString()
    }
    setEditingId(created.id)
    void commit([...drafts, created])
  }

  const updateGoal = (id: string, patch: Partial<HorizonGoal>) => {
    void commit(drafts.map((g) => (g.id === id ? { ...g, ...patch } : g)))
  }

  const toggleGoalCat = (goal: HorizonGoal, catId: string) => {
    const exists = goal.categoryIds.includes(catId)
    const nextIds = exists
      ? goal.categoryIds.filter((c) => c !== catId)
      : [...goal.categoryIds, catId]
    if (nextIds.length === 0) return
    updateGoal(goal.id, { categoryIds: nextIds })
  }

  const removeGoal = (id: string) => {
    void commit(drafts.filter((g) => g.id !== id))
    if (editingId === id) setEditingId(null)
  }

  // Last 14 days for gentle sparklines
  const last14Keys = useMemo(
    () => Array.from({ length: 14 }, (_, i) => addDays(todayKey, i - 13)),
    [todayKey]
  )
  const dayByDate = useMemo(() => new Map(yearDays.map((d) => [d.date, d])), [yearDays])

  const computeGoalMetrics = (goal: HorizonGoal) => {
    const catSet = new Set(goal.categoryIds)
    let loggedMin = 0

    for (const d of yearDays) {
      const inWindow =
        goal.period === 'week'
          ? weekSet.has(d.date)
          : goal.period === 'month'
            ? d.date.startsWith(currentMonthPrefix)
            : d.date.startsWith(String(currentYear))
      if (!inWindow) continue
      for (const t of d.traces) {
        if (catSet.has(t.categoryId)) {
          loggedMin += Math.max(0, t.endMin - t.startMin)
        }
      }
    }

    const spark = last14Keys.map((dk) => {
      const rec = dayByDate.get(dk)
      if (!rec) return 0
      return rec.traces
        .filter((t) => catSet.has(t.categoryId))
        .reduce((acc, t) => acc + Math.max(0, t.endMin - t.startMin), 0)
    })

    const targetMin = Math.max(60, goal.targetHours * 60)
    const pct = Math.min(100, Math.round((loggedMin / targetMin) * 100))
    return { loggedMin, targetMin, pct, spark }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Header */}
      <div
        className="shrink-0 px-6 pt-5 pb-4 border-b flex flex-wrap items-center justify-between gap-4"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <h1 className="font-serif-editorial text-[26px] leading-tight text-[var(--ink-primary)]">
            Horizons
          </h1>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            Quiet long-term anchors powered automatically by your recorded hours — no harsh deadlines, only visible compounding.
          </p>
        </div>

        <button
          type="button"
          onClick={addHorizon}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer"
          style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
        >
          <Plus size={14} />
          <span>New Horizon</span>
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        {drafts.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <Target size={26} className="mx-auto text-[var(--ink-tertiary)]" strokeWidth={1.5} />
            <h2 className="font-serif-editorial text-[24px] text-[var(--ink-primary)]">
              Name what you want your hours to grow toward
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] max-w-[420px] mx-auto leading-relaxed">
              Every logged trace automatically advances the horizons connected to its category.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-[1060px] pb-8">
            {drafts.map((goal) => {
              const { loggedMin, pct, spark } = computeGoalMetrics(goal)
              const maxSpark = Math.max(60, ...spark)
              const isEditing = editingId === goal.id

              return (
                <article
                  key={goal.id}
                  className="p-5 rounded-2xl border space-y-4 flex flex-col justify-between"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: isEditing ? goal.color : 'var(--border-hairline)',
                    boxShadow: 'var(--shadow-subtle)'
                  }}
                >
                  <div className="space-y-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: goal.color }}
                          />
                          <span className="font-mono-horology text-[10.5px] uppercase tracking-[0.08em] text-[var(--ink-tertiary)]">
                            {PERIOD_LABELS[goal.period]}
                          </span>
                        </div>

                        {isEditing ? (
                          <div className="mt-1.5 space-y-1.5">
                            <input
                              value={goal.title}
                              onChange={(e) => updateGoal(goal.id, { title: e.target.value })}
                              className="w-full px-2.5 py-1 rounded-lg border text-sm font-medium outline-none selectable"
                              style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                            />
                            <input
                              value={goal.subtitle || ''}
                              onChange={(e) => updateGoal(goal.id, { subtitle: e.target.value })}
                              placeholder="Quiet intention..."
                              className="w-full px-2.5 py-1 rounded-lg border text-xs outline-none selectable"
                              style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                            />
                          </div>
                        ) : (
                          <>
                            <h2 className="mt-1 font-serif-editorial text-[22px] leading-snug text-[var(--ink-primary)]">
                              {goal.title}
                            </h2>
                            {goal.subtitle && (
                              <p className="text-xs text-[var(--ink-secondary)] mt-0.5 leading-relaxed">
                                {goal.subtitle}
                              </p>
                            )}
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingId(isEditing ? null : goal.id)}
                          className="px-2.5 py-1 rounded-lg border text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        >
                          {isEditing ? 'Done' : 'Edit'}
                        </button>
                        {isEditing && (
                          <button
                            type="button"
                            onClick={() => removeGoal(goal.id)}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--ink-tertiary)] hover:text-[var(--accent-meridian)] hover:bg-[var(--accent-meridian-soft)] cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Progress Readout & Fine Mineral Bar */}
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between">
                        <span className="font-mono-horology text-[20px] font-medium text-[var(--ink-primary)]">
                          {formatDuration(loggedMin)}
                          <span className="text-xs font-normal text-[var(--ink-tertiary)]">
                            {' '}
                            / {goal.targetHours}h target
                          </span>
                        </span>
                        <span
                          className="font-mono-horology text-xs font-medium"
                          style={{ color: goal.color }}
                        >
                          {pct}%
                        </span>
                      </div>

                      <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${Math.max(pct > 0 ? 3 : 0, pct)}%`, backgroundColor: goal.color }}
                        />
                      </div>
                    </div>

                    {/* 14-Day Gentle Momentum Sparkline */}
                    <div className="space-y-1 pt-1">
                      <div className="flex items-center justify-between text-[10px] font-mono-horology text-[var(--ink-tertiary)]">
                        <span>LAST 14 DAYS RHYTHM</span>
                        <span>
                          {spark.filter((v) => v > 0).length}/14 active days
                        </span>
                      </div>
                      <div className="flex items-end gap-1 h-9">
                        {spark.map((mins, idx) => (
                          <div
                            key={idx}
                            title={`${last14Keys[idx]}: ${formatDuration(mins)}`}
                            className="flex-1 rounded-sm transition-all"
                            style={{
                              height: `${mins > 0 ? Math.max(18, (mins / maxSpark) * 100) : 10}%`,
                              backgroundColor: mins > 0 ? goal.color : 'var(--bg-muted)',
                              opacity: mins > 0 ? 0.85 : 0.45
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Inline Editor Controls */}
                    {isEditing && (
                      <div
                        className="pt-3 border-t space-y-3"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] uppercase tracking-[0.08em] text-[var(--ink-tertiary)] mb-1">
                              Period
                            </label>
                            <select
                              value={goal.period}
                              onChange={(e) =>
                                updateGoal(goal.id, { period: e.target.value as HorizonPeriod })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none cursor-pointer"
                              style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                            >
                              <option value="week">Weekly Target</option>
                              <option value="month">Monthly Target</option>
                              <option value="year">Annual Target</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] uppercase tracking-[0.08em] text-[var(--ink-tertiary)] mb-1">
                              Target Hours
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={2000}
                              value={goal.targetHours}
                              onChange={(e) =>
                                updateGoal(goal.id, {
                                  targetHours: Math.max(1, Number(e.target.value) || 1)
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border font-mono-horology text-xs outline-none"
                              style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.08em] text-[var(--ink-tertiary)] mb-1.5">
                            Connected Categories
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {categories.map((cat) => {
                              const active = goal.categoryIds.includes(cat.id)
                              return (
                                <button
                                  key={cat.id}
                                  type="button"
                                  onClick={() => toggleGoalCat(goal, cat.id)}
                                  className="px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer"
                                  style={{
                                    backgroundColor: active ? hexToRgba(cat.color, 0.18) : 'transparent',
                                    borderColor: active ? cat.color : 'var(--border-hairline)',
                                    color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                                  }}
                                >
                                  {cat.name}
                                </button>
                              )
                            })}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {MINERAL_PALETTE.map((sw) => (
                            <button
                              key={sw.hex}
                              type="button"
                              onClick={() => updateGoal(goal.id, { color: sw.hex })}
                              className="w-4 h-4 rounded-full cursor-pointer"
                              style={{
                                backgroundColor: sw.hex,
                                boxShadow:
                                  goal.color === sw.hex
                                    ? '0 0 0 2px var(--bg-surface), 0 0 0 3.5px var(--ink-primary)'
                                    : 'none'
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
