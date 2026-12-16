import { RefreshCw, Send, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { computeReviewAnalytics, type EnergyCurvePoint } from '@shared/analytics'
import { addDays, formatDuration, formatShortDate, toDateKey } from '@shared/time'
import type { AIReviewResult, DayRecord } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { CategoryIcon } from './CategoryIcon'

type ReviewRange = 'day' | 'week' | 'month' | 'year'

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[Math.min(points.length - 1, i + 2)]
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = p1.y + (p2.y - p0.y) / 6
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
  }
  return d
}

export function ReviewView() {
  const {
    selectedDate,
    day,
    categories,
    settings,
    revision,
    updateReflection,
    setActiveView,
    showToast
  } = useDaymarkStore()

  const [range, setRange] = useState<ReviewRange>('week')
  const [days, setDays] = useState<DayRecord[]>([])
  const [hoveredBucket, setHoveredBucket] = useState<EnergyCurvePoint | null>(null)
  const [reflectionDraft, setReflectionDraft] = useState('')
  const [aiResult, setAiResult] = useState<AIReviewResult | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [aiTab, setAiTab] = useState<'synthesize' | 'ask'>('synthesize')
  const [askInput, setAskInput] = useState('')
  const [askAnswer, setAskAnswer] = useState<string | null>(null)
  const [askLoading, setAskLoading] = useState(false)

  useEffect(() => {
    setReflectionDraft(day?.reflection || '')
  }, [day?.date, day?.reflection])

  const rangeSpan = useMemo(() => {
    if (range === 'day') return { start: selectedDate, end: selectedDate, label: formatShortDate(selectedDate) }
    if (range === 'week') {
      const start = addDays(selectedDate, -6)
      return { start, end: selectedDate, label: `${formatShortDate(start)} – ${formatShortDate(selectedDate)}` }
    }
    if (range === 'month') {
      const start = addDays(selectedDate, -29)
      return { start, end: selectedDate, label: 'Last 30 Days' }
    }
    const year = selectedDate.slice(0, 4)
    return { start: `${year}-01-01`, end: `${year}-12-31`, label: `Year ${year}` }
  }, [range, selectedDate])

  useEffect(() => {
    let active = true
    void window.daymark.loadDaysRange(rangeSpan.start, rangeSpan.end).then((loaded) => {
      if (active) setDays(loaded)
    })
    return () => {
      active = false
    }
  }, [rangeSpan.start, rangeSpan.end, revision])

  const analytics = useMemo(
    () => computeReviewAnalytics(days, categories, toDateKey()),
    [days, categories]
  )

  const handleSynthesizeAI = async () => {
    setAiLoading(true)
    setAiError(null)
    try {
      const res = await window.daymark.generateAIReflection(days, rangeSpan.label)
      setAiResult(res)
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI provider.')
    } finally {
      setAiLoading(false)
    }
  }

  const handleAskArchive = async (promptText?: string) => {
    const q = (promptText ?? askInput).trim()
    if (!q || askLoading) return
    if (promptText) setAskInput(promptText)
    setAskLoading(true)
    setAiError(null)
    try {
      const answer = await window.daymark.askArchiveAI(days, rangeSpan.label, q)
      setAskAnswer(answer)
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI provider.')
    } finally {
      setAskLoading(false)
    }
  }

  const handleSaveAiToReflection = async () => {
    if (!aiResult) return
    const text = [
      aiResult.summary,
      aiResult.patterns.length > 0 ? '\n' + aiResult.patterns.map((p) => `• ${p}`).join('\n') : '',
      `\n${aiResult.encouragement}`
    ]
      .filter(Boolean)
      .join('\n')
    setReflectionDraft(text)
    await updateReflection(text)
    showToast('Saved reflection into today’s JSON archive')
  }

  // SVG Circadian Energy Curve geometry
  const W = 680
  const H = 190
  const PAD_L = 42
  const PAD_R = 16
  const PAD_T = 18
  const PAD_B = 28
  const plotW = W - PAD_L - PAD_R
  const plotH = H - PAD_T - PAD_B
  const zeroY = PAD_T + plotH * 0.56

  const curvePts = analytics.energyCurve.map((pt, idx) => ({
    x: PAD_L + (idx / 47) * plotW,
    y: zeroY - pt.score * (plotH * 0.44),
    pt
  }))
  const linePath = buildSmoothPath(curvePts)
  const areaPath =
    curvePts.length > 0
      ? `${linePath} L ${curvePts[curvePts.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)} L ${curvePts[0].x.toFixed(1)} ${zeroY.toFixed(1)} Z`
      : ''

  // Recent 14 days for stacked rhythm chart
  const rhythmSlice = analytics.dailyRhythm.slice(-14)
  const maxDayMin = Math.max(360, ...rhythmSlice.map((d) => d.totalMinutes))

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Header */}
      <div
        className="shrink-0 px-6 pt-5 pb-4 border-b flex flex-wrap items-center justify-between gap-4"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <h1 className="font-serif-editorial text-[24px] leading-tight text-[var(--ink-primary)]">
            Review
          </h1>
          <p className="mt-1.5 text-xs text-[var(--ink-secondary)]">
            Quiet telemetry, circadian energy rhythm, and reflection · <span className="font-mono-horology">{rangeSpan.label}</span>
          </p>
        </div>

        <div
          className="flex items-center p-0.5 rounded-xl border text-xs"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)'
          }}
        >
          {(['day', 'week', 'month', 'year'] as ReviewRange[]).map((r) => {
            const active = range === r
            return (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className="px-3.5 py-1.5 rounded-lg capitalize font-medium transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                  boxShadow: active ? 'var(--shadow-subtle)' : 'none'
                }}
              >
                {r}
              </button>
            )
          })}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            {
              label: 'Recorded Time',
              value: formatDuration(analytics.totalMinutes),
              sub: `${analytics.activeDays} active ${analytics.activeDays === 1 ? 'day' : 'days'}`
            },
            {
              label: 'Daily Average',
              value: formatDuration(analytics.averageMinutesPerActiveDay),
              sub: 'across recorded days'
            },
            {
              label: 'Deepest Focus Block',
              value: analytics.longestFocusMinutes > 0 ? formatDuration(analytics.longestFocusMinutes) : '—',
              sub: 'longest continuous high-focus trace'
            },
            {
              label: 'Peak Energy Window',
              value: analytics.peakEnergyWindow || 'Gathering data',
              sub: 'derived passively from pillars'
            }
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="p-4 rounded-2xl border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                boxShadow: 'var(--shadow-subtle)'
              }}
            >
              <div className="text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)]">
                {kpi.label}
              </div>
              <div className="mt-2 font-mono-horology text-[22px] font-medium text-[var(--ink-primary)] leading-tight">
                {kpi.value}
              </div>
              <div className="mt-1 text-[11px] text-[var(--ink-secondary)]">{kpi.sub}</div>
            </div>
          ))}
        </div>

        {/* Circadian Energy Curve */}
        <div
          className="p-5 rounded-2xl border space-y-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            boxShadow: 'var(--shadow-subtle)'
          }}
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-serif-editorial text-[22px] leading-none text-[var(--ink-primary)]">
                Circadian Energy Curve
              </h2>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Automatically averaged from your pillar energy signatures across 24 hours — no manual scoring needed.
              </p>
            </div>
            {hoveredBucket && (
              <div className="font-mono-horology text-xs px-3 py-1 rounded-full border" style={{ borderColor: 'var(--border-hairline)' }}>
                {hoveredBucket.label} ·{' '}
                <span style={{ color: 'var(--accent-meridian)' }}>
                  {hoveredBucket.score > 0.35
                    ? 'High Focus'
                    : hoveredBucket.score > 0.1
                      ? 'Restorative'
                      : hoveredBucket.score < -0.15
                        ? 'Low Energy'
                        : 'Steady'}
                </span>
              </div>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto max-h-[210px]">
              <defs>
                <linearGradient id="energyFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent-meridian)" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="var(--accent-meridian)" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Y guide labels */}
              <text x={PAD_L - 8} y={PAD_T + 8} textAnchor="end" fontSize="9.5" fill="var(--ink-tertiary)" fontFamily="IBM Plex Mono, monospace">
                High
              </text>
              <text x={PAD_L - 8} y={zeroY + 3} textAnchor="end" fontSize="9.5" fill="var(--ink-tertiary)" fontFamily="IBM Plex Mono, monospace">
                Calm
              </text>
              <text x={PAD_L - 8} y={H - PAD_B - 2} textAnchor="end" fontSize="9.5" fill="var(--ink-tertiary)" fontFamily="IBM Plex Mono, monospace">
                Low
              </text>

              {/* Baseline */}
              <line
                x1={PAD_L}
                y1={zeroY}
                x2={W - PAD_R}
                y2={zeroY}
                stroke="var(--border-strong)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />

              {/* X hour ticks */}
              {[0, 4, 8, 12, 16, 20, 24].map((h) => {
                const x = PAD_L + (h / 24) * plotW
                return (
                  <g key={h}>
                    <line
                      x1={x}
                      y1={PAD_T}
                      x2={x}
                      y2={H - PAD_B}
                      stroke="var(--border-hairline)"
                      strokeWidth="1"
                    />
                    <text
                      x={x}
                      y={H - 9}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="var(--ink-tertiary)"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {`${String(h).padStart(2, '0')}:00`}
                    </text>
                  </g>
                )
              })}

              {/* Curve Fill & Stroke */}
              {areaPath && <path d={areaPath} fill="url(#energyFill)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="var(--accent-meridian)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              )}

              {/* Interactive Hover Targets */}
              {curvePts.map(({ x, y, pt }) => (
                <g key={pt.bucketIndex}>
                  <rect
                    x={x - plotW / 96}
                    y={PAD_T}
                    width={plotW / 48}
                    height={plotH}
                    fill="transparent"
                    onMouseEnter={() => setHoveredBucket(pt)}
                    onMouseLeave={() => setHoveredBucket(null)}
                  />
                  {hoveredBucket?.bucketIndex === pt.bucketIndex && (
                    <circle
                      cx={x}
                      cy={y}
                      r={4}
                      fill="var(--accent-meridian)"
                      stroke="var(--bg-surface)"
                      strokeWidth="2"
                    />
                  )}
                </g>
              ))}
            </svg>
          </div>
        </div>

        {/* Pillar Allocation & Stacked Daily Rhythm */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Pillar Breakdown */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <h2 className="font-serif-editorial text-[22px] leading-none text-[var(--ink-primary)]">
              Time by Pillar
            </h2>
            {analytics.categoryBreakdown.length === 0 ? (
              <p className="text-xs text-[var(--ink-tertiary)] py-6">
                No recorded traces in this window yet.
              </p>
            ) : (
              <div className="space-y-3">
                {analytics.categoryBreakdown.map(({ category, minutes, percentage, traceCount }) => (
                  <div key={category.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-medium text-[var(--ink-primary)]">
                        <CategoryIcon name={category.icon} size={13} style={{ color: category.color }} />
                        <span>{category.name}</span>
                        <span className="text-[11px] font-normal text-[var(--ink-tertiary)]">
                          · {traceCount} {traceCount === 1 ? 'trace' : 'traces'}
                        </span>
                      </span>
                      <span className="font-mono-horology text-[11.5px] text-[var(--ink-secondary)]">
                        {formatDuration(minutes)} ({Math.round(percentage)}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(2, percentage)}%`, backgroundColor: category.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Stacked Daily Rhythm */}
          <div
            className="p-5 rounded-2xl border space-y-4 flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <h2 className="font-serif-editorial text-[22px] leading-none text-[var(--ink-primary)]">
              Daily Rhythm
            </h2>
            {rhythmSlice.length === 0 ? (
              <p className="text-xs text-[var(--ink-tertiary)] py-6">
                Recorded days in this range will stack cleanly here.
              </p>
            ) : (
              <div className="flex items-end gap-2 h-[170px] pt-4">
                {rhythmSlice.map((pt) => (
                  <div key={pt.date} className="flex-1 flex flex-col items-center h-full justify-end gap-1.5 min-w-0">
                    <div
                      className="w-full max-w-[26px] flex flex-col-reverse rounded-md overflow-hidden"
                      style={{ height: `${Math.max(4, (pt.totalMinutes / maxDayMin) * 136)}px` }}
                      title={`${pt.date}: ${formatDuration(pt.totalMinutes)}`}
                    >
                      {categories.map((cat) => {
                        const mins = pt.byCategory[cat.id] || 0
                        if (mins <= 0) return null
                        return (
                          <div
                            key={cat.id}
                            style={{
                              height: `${(mins / Math.max(1, pt.totalMinutes)) * 100}%`,
                              backgroundColor: cat.color
                            }}
                          />
                        )
                      })}
                    </div>
                    <span className="font-mono-horology text-[9.5px] text-[var(--ink-tertiary)] truncate">
                      {pt.date.slice(8)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Reflection + Opt-in Local/BYOK AI Companion */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pb-6">
          {/* Manual Daily Reflection */}
          <div
            className="p-5 rounded-2xl border space-y-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif-editorial text-[22px] leading-none text-[var(--ink-primary)]">
                Daily Reflection
              </h2>
              <span className="font-mono-horology text-[11px] text-[var(--ink-tertiary)]">
                {selectedDate}
              </span>
            </div>
            <textarea
              value={reflectionDraft}
              onChange={(e) => setReflectionDraft(e.target.value)}
              onBlur={() => {
                if (reflectionDraft !== (day?.reflection || '')) {
                  void updateReflection(reflectionDraft)
                }
              }}
              rows={6}
              placeholder="What felt steady today? What gave you quiet energy, or what do you want to carry into tomorrow?"
              className="w-full p-3.5 rounded-xl border text-[13px] leading-relaxed outline-none resize-none selectable focus:border-[var(--border-strong)]"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)'
              }}
            />
          </div>

          {/* Opt-in AI Companion (Offline by Default) */}
          <div
            className="p-5 rounded-2xl border flex flex-col justify-between space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles size={15} style={{ color: 'var(--accent-meridian)' }} />
                  <h2 className="font-serif-editorial text-[22px] leading-none text-[var(--ink-primary)]">
                    AI Reflection Companion
                  </h2>
                </div>
                <span
                  className="font-mono-horology text-[10.5px] px-2 py-0.5 rounded-full border"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: settings.ai.enabled ? 'var(--accent-meridian)' : 'var(--ink-tertiary)'
                  }}
                >
                  {settings.ai.enabled ? settings.ai.provider.toUpperCase() : '100% OFFLINE'}
                </span>
              </div>

              {!settings.ai.enabled ? (
                <div className="py-4 space-y-3">
                  <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                    Daymark stays completely offline by default. Whenever you wish, you can connect{' '}
                    <strong className="font-medium text-[var(--ink-primary)]">DeepSeek</strong>, local{' '}
                    <strong className="font-medium text-[var(--ink-primary)]">Ollama</strong>, or your own{' '}
                    <strong className="font-medium text-[var(--ink-primary)]">OpenAI / Gemini</strong> key to synthesize calm reflections and ask your archive questions strictly on demand.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveView('settings')}
                    className="px-3.5 py-2 rounded-xl border text-xs font-medium hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    Configure DeepSeek / AI in Settings
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Synthesize / Ask Archive switcher */}
                  <div
                    className="inline-flex p-0.5 rounded-lg border text-[11px]"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setAiTab('synthesize')}
                      className="px-2.5 py-1 rounded-md font-medium cursor-pointer"
                      style={{
                        backgroundColor: aiTab === 'synthesize' ? 'var(--bg-surface)' : 'transparent',
                        color: aiTab === 'synthesize' ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                      }}
                    >
                      Synthesize
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiTab('ask')}
                      className="px-2.5 py-1 rounded-md font-medium cursor-pointer"
                      style={{
                        backgroundColor: aiTab === 'ask' ? 'var(--bg-surface)' : 'transparent',
                        color: aiTab === 'ask' ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                      }}
                    >
                      Ask Archive
                    </button>
                  </div>

                  {aiError && (
                    <div className="p-3 rounded-xl text-xs border border-[#DF8B62]/40 bg-[#DF8B62]/10 text-[var(--ink-primary)]">
                      {aiError}
                    </div>
                  )}

                  {aiTab === 'synthesize' ? (
                    aiResult ? (
                      <div className="space-y-2.5 text-xs leading-relaxed selectable">
                        <p className="text-[var(--ink-primary)]">{aiResult.summary}</p>
                        {aiResult.patterns.length > 0 && (
                          <ul className="space-y-1 text-[var(--ink-secondary)]">
                            {aiResult.patterns.map((p, i) => (
                              <li key={i}>• {p}</li>
                            ))}
                          </ul>
                        )}
                        <p className="font-serif-editorial italic text-[15px] text-[var(--accent-meridian)]">
                          “{aiResult.encouragement}”
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                        Ready to synthesize a gentle reflection for{' '}
                        <strong className="font-medium text-[var(--ink-primary)]">{rangeSpan.label}</strong> using{' '}
                        <span className="font-mono-horology">{settings.ai.model}</span>. Nothing is ever sent automatically.
                      </p>
                    )
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          'What lifted my energy most?',
                          'Notice small wins I overlooked',
                          'Suggest a gentle rhythm for tomorrow'
                        ].map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => void handleAskArchive(q)}
                            className="px-2.5 py-1 rounded-full border text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                            style={{ borderColor: 'var(--border-hairline)' }}
                          >
                            {q}
                          </button>
                        ))}
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault()
                          void handleAskArchive()
                        }}
                        className="flex items-center gap-2 px-3 py-2 rounded-xl border"
                        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                      >
                        <input
                          value={askInput}
                          onChange={(e) => setAskInput(e.target.value)}
                          placeholder="Ask anything about your recorded days (English or 中文)..."
                          className="flex-1 bg-transparent text-xs outline-none selectable"
                        />
                        <button
                          type="submit"
                          disabled={!askInput.trim() || askLoading}
                          className="w-6 h-6 rounded-md flex items-center justify-center disabled:opacity-35 cursor-pointer"
                          style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                        >
                          <Send size={11} />
                        </button>
                      </form>

                      {askLoading && (
                        <p className="text-xs text-[var(--ink-tertiary)]">Reading your local archive…</p>
                      )}
                      {askAnswer && !askLoading && (
                        <div
                          className="p-3 rounded-xl border text-xs leading-relaxed whitespace-pre-wrap selectable text-[var(--ink-primary)] max-h-[200px] overflow-y-auto"
                          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                        >
                          {askAnswer}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {settings.ai.enabled && aiTab === 'synthesize' && (
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={aiLoading || days.length === 0}
                  onClick={() => void handleSynthesizeAI()}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-opacity disabled:opacity-40 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--ink-primary)',
                    color: 'var(--bg-surface)'
                  }}
                >
                  <RefreshCw size={12} className={aiLoading ? 'animate-spin' : ''} />
                  <span>{aiLoading ? 'Synthesizing…' : 'Synthesize Reflection'}</span>
                </button>
                {aiResult && (
                  <button
                    type="button"
                    onClick={() => void handleSaveAiToReflection()}
                    className="px-3 py-2 rounded-xl border text-xs font-medium hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    Save to Daily Reflection
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
