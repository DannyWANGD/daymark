import { Plus, RotateCcw, Tag, Target, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { DEFAULT_CATEGORIES, DEFAULT_GOALS, MINERAL_PALETTE } from '@shared/defaults'
import { addDays, createId, formatDuration, getWeekDates, hexToRgba, toDateKey } from '@shared/time'
import type { Category, DayRecord, HorizonGoal, HorizonPeriod, TraceEntry } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { CategoryIcon } from './CategoryIcon'

const PERIOD_LABELS: Record<HorizonPeriod, string> = {
  week: 'Weekly Rhythm',
  month: 'Monthly Target',
  year: 'Annual Horizon'
}

export function traceMatchesHorizon(
  trace: TraceEntry,
  goal: HorizonGoal,
  subNameById: Map<string, string>
): boolean {
  const subs = goal.subCategoryIds || []
  const kws = (goal.keywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean)

  // 1. Sub-category binding (preferred granular mode) or fallback to parent categories
  const categoryMatched =
    subs.length > 0
      ? Boolean(trace.subCategoryId && subs.includes(trace.subCategoryId))
      : goal.categoryIds.length === 0 || goal.categoryIds.includes(trace.categoryId)

  if (!categoryMatched) return false

  // 2. Optional topic keyword refinement (e.g., "ROS2", "Algorithms")
  if (kws.length > 0) {
    const haystack = [
      trace.title,
      trace.note || '',
      trace.subCategoryId ? subNameById.get(trace.subCategoryId) || '' : ''
    ]
      .join(' ')
      .toLowerCase()
    return kws.some((kw) => haystack.includes(kw))
  }

  return true
}

export function HorizonsView() {
  const { goals, saveGoals, categories, saveCategories, dayRevision, showToast } = useDaymarkStore()
  const [drafts, setDrafts] = useState<HorizonGoal[]>(goals)
  const [yearDays, setYearDays] = useState<DayRecord[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [newSubDraft, setNewSubDraft] = useState<Record<string, string>>({})
  const [kwInputMap, setKwInputMap] = useState<Record<string, string>>({})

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
  }, [currentYear, dayRevision])

  const subLookup = useMemo(() => {
    const map = new Map<string, { subName: string; parent: Category }>()
    for (const cat of categories) {
      for (const sub of cat.subCategories) {
        map.set(sub.id, { subName: sub.name, parent: cat })
      }
    }
    return map
  }, [categories])

  const subNameById = useMemo(() => {
    const m = new Map<string, string>()
    subLookup.forEach((v, k) => m.set(k, v.subName))
    return m
  }, [subLookup])

  const commit = async (next: HorizonGoal[]) => {
    setDrafts(next)
    await saveGoals(next)
  }

  const addHorizon = () => {
    const color = MINERAL_PALETTE[drafts.length % MINERAL_PALETTE.length].hex
    const firstCat = categories[0]
    const firstSub = firstCat?.subCategories[0]
    const created: HorizonGoal = {
      id: createId('goal'),
      title: firstSub ? `${firstSub.name} Practice` : 'New Focus Horizon',
      subtitle: 'Focused hours invested in a specific sub-topic',
      targetHours: 8,
      period: 'week',
      categoryIds: firstCat ? [firstCat.id] : [],
      subCategoryIds: firstSub ? [firstSub.id] : [],
      keywords: [],
      color,
      createdAt: new Date().toISOString()
    }
    setEditingId(created.id)
    void commit([...drafts, created])
  }

  const updateGoal = (id: string, patch: Partial<HorizonGoal>) => {
    void commit(drafts.map((g) => (g.id === id ? { ...g, ...patch } : g)))
  }

  const toggleSubCategory = (goal: HorizonGoal, subId: string, parentCatId: string) => {
    const current = goal.subCategoryIds || []
    const exists = current.includes(subId)
    const nextSubs = exists ? current.filter((s) => s !== subId) : [...current, subId]
    const nextParentIds = Array.from(
      new Set(
        nextSubs
          .map((sid) => subLookup.get(sid)?.parent.id)
          .filter((id): id is string => Boolean(id))
      )
    )
    updateGoal(goal.id, {
      subCategoryIds: nextSubs,
      categoryIds: nextParentIds.length > 0 ? nextParentIds : [parentCatId]
    })
  }

  const handleQuickAddSubCategory = async (catId: string, goal: HorizonGoal) => {
    const name = (newSubDraft[catId] || '').trim()
    if (!name) return
    const newSub = { id: createId('sub'), name }
    const nextCats = categories.map((c) =>
      c.id === catId ? { ...c, subCategories: [...c.subCategories, newSub] } : c
    )
    setNewSubDraft((m) => ({ ...m, [catId]: '' }))
    await saveCategories(nextCats)
    const nextSubs = [...(goal.subCategoryIds || []), newSub.id]
    updateGoal(goal.id, {
      subCategoryIds: nextSubs,
      categoryIds: Array.from(new Set([...(goal.categoryIds || []), catId]))
    })
  }

  const removeGoal = (id: string) => {
    void commit(drafts.filter((g) => g.id !== id))
    if (editingId === id) setEditingId(null)
  }

  const last14Keys = useMemo(
    () => Array.from({ length: 14 }, (_, i) => addDays(todayKey, i - 13)),
    [todayKey]
  )
  const dayByDate = useMemo(() => new Map(yearDays.map((d) => [d.date, d])), [yearDays])

  const computeGoalMetrics = (goal: HorizonGoal) => {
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
        if (traceMatchesHorizon(t, goal, subNameById)) {
          loggedMin += Math.max(0, t.endMin - t.startMin)
        }
      }
    }

    const spark = last14Keys.map((dk) => {
      const rec = dayByDate.get(dk)
      if (!rec) return 0
      return rec.traces
        .filter((t) => traceMatchesHorizon(t, goal, subNameById))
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
            Bind each horizon to specific <strong className="font-medium text-[var(--ink-primary)]">sub-categories</strong> (and optional keywords like <span className="font-mono-horology">ROS2</span>) so your study tracks stay surgical, never blended together.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              // Ensure curated sub-categories exist if user hasn't updated pillars yet
              const existingSubIds = new Set(categories.flatMap((c) => c.subCategories.map((s) => s.id)))
              const missingAny = DEFAULT_GOALS.some((g) =>
                (g.subCategoryIds || []).some((sid) => !existingSubIds.has(sid))
              )
              if (missingAny) {
                void saveCategories(DEFAULT_CATEGORIES)
              }
              void commit(DEFAULT_GOALS)
              showToast('Loaded curated Research & Life Horizons')
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            style={{ borderColor: 'var(--border-hairline)' }}
            title="Load curated Research, Coursework, Reading, Walks & Experiences horizons"
          >
            <RotateCcw size={13} />
            <span>Load Curated Preset</span>
          </button>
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
              Bind a horizon to exact sub-categories (e.g. Mind · Reading or Craft · Engineering) and optional keywords.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-[1120px] pb-8">
            {drafts.map((goal) => {
              const { loggedMin, pct, spark } = computeGoalMetrics(goal)
              const maxSpark = Math.max(60, ...spark)
              const isEditing = editingId === goal.id
              const boundSubs = (goal.subCategoryIds || [])
                .map((sid) => ({ id: sid, info: subLookup.get(sid) }))
                .filter((x) => Boolean(x.info))
              const kwValue =
                kwInputMap[goal.id] !== undefined ? kwInputMap[goal.id] : (goal.keywords || []).join(', ')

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
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: goal.color }}
                          />
                          <span className="font-mono-horology text-[10.5px] uppercase tracking-[0.08em] text-[var(--ink-tertiary)]">
                            {PERIOD_LABELS[goal.period]}
                          </span>
                        </div>

                        {isEditing ? (
                          <div className="mt-2 space-y-1.5">
                            <input
                              value={goal.title}
                              onChange={(e) => updateGoal(goal.id, { title: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg border text-sm font-medium outline-none selectable"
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

                        {/* Granular Bound Sub-Category & Keyword Badges */}
                        <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
                          {boundSubs.length > 0 ? (
                            boundSubs.map(({ id, info }) => (
                              <span
                                key={id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px]"
                                style={{
                                  backgroundColor: hexToRgba(info!.parent.color, 0.14),
                                  borderColor: hexToRgba(info!.parent.color, 0.35),
                                  color: 'var(--ink-primary)'
                                }}
                              >
                                <CategoryIcon
                                  name={info!.parent.icon}
                                  size={10.5}
                                  style={{ color: info!.parent.color }}
                                />
                                <span className="opacity-70">{info!.parent.name} ·</span>
                                <span className="font-medium">{info!.subName}</span>
                              </span>
                            ))
                          ) : (
                            <span className="text-[11px] text-[var(--ink-tertiary)]">
                              Tracks whole category ({goal.categoryIds.join(', ')}) — click Edit to bind specific sub-categories
                            </span>
                          )}

                          {(goal.keywords || []).filter(Boolean).map((kw) => (
                            <span
                              key={kw}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono-horology text-[10.5px]"
                              style={{
                                backgroundColor: 'var(--bg-elevated)',
                                borderColor: 'var(--border-strong)',
                                color: 'var(--accent-meridian)'
                              }}
                            >
                              <Tag size={9.5} />
                              {kw}
                            </span>
                          ))}
                        </div>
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
                        <span className="font-mono-horology text-xs font-medium" style={{ color: goal.color }}>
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
                        <span>{spark.filter((v) => v > 0).length}/14 active days</span>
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

                    {/* Inline Granular Sub-Category & Keyword Binding Editor */}
                    {isEditing && (
                      <div
                        className="pt-3.5 border-t space-y-3.5"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] uppercase tracking-[0.08em] text-[var(--ink-tertiary)] mb-1">
                              Cadence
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

                        {/* Grouped Sub-Category Picker (with quick inline add!) */}
                        <div className="space-y-2">
                          <label className="block text-[10px] uppercase tracking-[0.08em] text-[var(--ink-tertiary)]">
                            Bind Specific Sub-Categories
                          </label>
                          <div
                            className="p-3 rounded-xl border space-y-2.5 max-h-[210px] overflow-y-auto"
                            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                          >
                            {categories.map((cat) => (
                              <div key={cat.id} className="space-y-1">
                                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cat.color }} />
                                  <span>{cat.name}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 pl-3.5">
                                  {cat.subCategories.map((sub) => {
                                    const active = (goal.subCategoryIds || []).includes(sub.id)
                                    return (
                                      <button
                                        key={sub.id}
                                        type="button"
                                        onClick={() => toggleSubCategory(goal, sub.id, cat.id)}
                                        className="px-2 py-0.5 rounded-md border text-[11px] transition-colors cursor-pointer"
                                        style={{
                                          backgroundColor: active ? hexToRgba(cat.color, 0.2) : 'var(--bg-surface)',
                                          borderColor: active ? cat.color : 'var(--border-hairline)',
                                          color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                                        }}
                                      >
                                        {sub.name}
                                      </button>
                                    )
                                  })}
                                  <input
                                    value={newSubDraft[cat.id] || ''}
                                    onChange={(e) =>
                                      setNewSubDraft((m) => ({ ...m, [cat.id]: e.target.value }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault()
                                        void handleQuickAddSubCategory(cat.id, goal)
                                      }
                                    }}
                                    placeholder="+ New sub..."
                                    className="w-24 px-1.5 py-0.5 text-[10.5px] bg-transparent outline-none selectable border-b border-transparent focus:border-[var(--border-strong)]"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Optional Keyword Filter */}
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.08em] text-[var(--ink-tertiary)] mb-1">
                            Optional Keyword Filter (comma-separated, e.g. ROS2, Paper)
                          </label>
                          <input
                            value={kwValue}
                            onChange={(e) => setKwInputMap((m) => ({ ...m, [goal.id]: e.target.value }))}
                            onBlur={() => {
                              const parsed = kwValue
                                .split(/[,，]/)
                                .map((s) => s.trim())
                                .filter(Boolean)
                              updateGoal(goal.id, { keywords: parsed })
                            }}
                            placeholder="Leave blank to count all traces in selected sub-categories"
                            className="w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none selectable"
                            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                          />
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
