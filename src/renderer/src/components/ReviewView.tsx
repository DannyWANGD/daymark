import { BookOpen, Check, Edit3, Feather, MessageSquareText, RefreshCw, Send, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { computeReviewAnalytics, type EnergyCurvePoint } from '@shared/analytics'
import { addDays, formatDuration, formatEditorialDate, formatShortDate, toDateKey } from '@shared/time'
import type { AIReviewResult, DayRecord } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { CategoryIcon } from './CategoryIcon'
import { EditorialMarkdown } from './EditorialMarkdown'

type ReviewRange = 'day' | 'week' | 'month' | 'year'
type StudioTab = 'journal' | 'synthesis' | 'ask' | 'letter'

interface QATurn {
  id: number
  question: string
  answer: string
}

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

const STARTER_PROMPTS = [
  'What activities consistently lifted my energy?',
  'Notice small wins or steadiness I overlooked',
  'Suggest a gentle, realistic rhythm for tomorrow',
  'Summarize the emotional texture of these days'
]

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

  // Editorial Reflection & AI Studio state
  const [studioTab, setStudioTab] = useState<StudioTab>('synthesis')
  const [reflectionMode, setReflectionMode] = useState<'read' | 'edit'>('read')
  const [reflectionDraft, setReflectionDraft] = useState('')
  const [aiResult, setAiResult] = useState<AIReviewResult | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [savedFlag, setSavedFlag] = useState(false)

  const [askInput, setAskInput] = useState('')
  const [qaHistory, setQaHistory] = useState<QATurn[]>([])
  const [askLoading, setAskLoading] = useState(false)
  const [monthlyLetter, setMonthlyLetter] = useState<string | null>(null)
  const [letterLoading, setLetterLoading] = useState(false)
  const [trendDays, setTrendDays] = useState<DayRecord[]>([])

  useEffect(() => {
    let active = true
    void window.daymark
      .loadDaysRange(addDays(selectedDate, -29), selectedDate)
      .then((loaded) => {
        if (active) setTrendDays(loaded)
      })
    return () => {
      active = false
    }
  }, [selectedDate, revision])

  const trendAnalytics = useMemo(
    () => computeReviewAnalytics(trendDays, categories, toDateKey()),
    [trendDays, categories]
  )

  useEffect(() => {
    const existing = day?.reflection || ''
    setReflectionDraft(existing)
    setReflectionMode(existing.trim() ? 'read' : 'edit')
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
    setStudioTab('synthesis')
    setAiLoading(true)
    setAiError(null)
    setSavedFlag(false)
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
    setStudioTab('ask')
    setAskInput('')
    setAskLoading(true)
    setAiError(null)
    try {
      const answer = await window.daymark.askArchiveAI(days, rangeSpan.label, q)
      setQaHistory((prev) => [{ id: Date.now(), question: q, answer }, ...prev])
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI provider.')
    } finally {
      setAskLoading(false)
    }
  }

  const handleGenerateLetter = async () => {
    setStudioTab('letter')
    setLetterLoading(true)
    setAiError(null)
    try {
      const monthPrefix = selectedDate.slice(0, 7)
      const monthDays = await window.daymark.loadDaysRange(`${monthPrefix}-01`, `${monthPrefix}-31`)
      const label = new Date(`${monthPrefix}-15T12:00:00`).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric'
      })
      const text = await window.daymark.generateMonthlyLetterAI(monthDays, label)
      setMonthlyLetter(text)
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to compose monthly letter.')
    } finally {
      setLetterLoading(false)
    }
  }

  const saveTextToDailyReflection = async (markdownText: string) => {
    setReflectionDraft(markdownText)
    await updateReflection(markdownText)
    setReflectionMode('read')
    setSavedFlag(true)
    showToast(`Saved reflection into ${selectedDate}.json`)
    setTimeout(() => setSavedFlag(false), 2400)
  }

  const handleSaveSynthesis = async () => {
    if (!aiResult) return
    const md = [
      `## Reflection · ${rangeSpan.label}`,
      '',
      aiResult.summary,
      ...(aiResult.patterns.length > 0
        ? ['', '### Noticed Patterns', ...aiResult.patterns.map((p) => `- ${p}`)]
        : []),
      '',
      `> ${aiResult.encouragement}`
    ].join('\n')
    await saveTextToDailyReflection(md)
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
          <h1 className="font-serif-editorial text-[26px] leading-tight text-[var(--ink-primary)]">
            Review & Reflection
          </h1>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            Editorial reflection studio, circadian energy curve, and quiet telemetry ·{' '}
            <span className="font-mono-horology">{rangeSpan.label}</span>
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
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 pb-10">
        {/* ─── 1. HERO FULL-WIDTH EDITORIAL REFLECTION & AI STUDIO ────────── */}
        <section
          className="rounded-2xl border overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-subtle)'
          }}
        >
          {/* Studio Top Navigation Bar */}
          <div
            className="px-6 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)'
            }}
          >
            <div className="flex items-center gap-4 flex-wrap">
              <div className="flex items-center gap-2">
                <Sparkles size={15} style={{ color: 'var(--accent-meridian)' }} />
                <span className="font-serif-editorial text-[20px] leading-none text-[var(--ink-primary)]">
                  Reflection Studio
                </span>
              </div>

              <div
                className="flex items-center p-0.5 rounded-xl border text-xs"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)'
                }}
              >
                {(
                  [
                    { id: 'synthesis', label: 'AI Reflection', icon: Sparkles },
                    { id: 'ask', label: 'Ask Archive', icon: MessageSquareText },
                    { id: 'letter', label: 'Monthly Letter', icon: Feather },
                    { id: 'journal', label: 'Daily Journal', icon: BookOpen }
                  ] as const
                ).map((t) => {
                  const Icon = t.icon
                  const active = studioTab === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setStudioTab(t.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                        color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                        boxShadow: active ? 'var(--shadow-subtle)' : 'none'
                      }}
                    >
                      <Icon size={12.5} style={{ color: active ? 'var(--accent-meridian)' : 'currentColor' }} />
                      <span>{t.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveView('settings')}
                className="font-mono-horology text-[10.5px] px-2.5 py-1 rounded-full border transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
                style={{
                  borderColor: 'var(--border-hairline)',
                  color: settings.ai.enabled ? 'var(--accent-meridian)' : 'var(--ink-tertiary)'
                }}
                title="Configure AI provider in Settings"
              >
                {settings.ai.enabled
                  ? `${settings.ai.provider.toUpperCase()} · ${settings.ai.model}`
                  : 'OFFLINE · CLICK TO CONFIGURE AI'}
              </button>

              {settings.ai.enabled && studioTab === 'synthesis' && (
                <button
                  type="button"
                  disabled={aiLoading || days.length === 0}
                  onClick={() => void handleSynthesizeAI()}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-medium transition-opacity disabled:opacity-40 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--ink-primary)',
                    color: 'var(--bg-surface)'
                  }}
                >
                  <RefreshCw size={12.5} className={aiLoading ? 'animate-spin' : ''} />
                  <span>{aiLoading ? 'Writing reflection…' : aiResult ? 'Regenerate' : 'Synthesize Reflection'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Studio Body — Spacious Magazine Spread */}
          <div className="px-7 py-6">
            {aiError && (
              <div
                className="mb-5 px-4 py-3 rounded-xl border text-xs leading-relaxed selectable"
                style={{
                  borderColor: 'rgba(223, 139, 98, 0.45)',
                  backgroundColor: 'var(--accent-meridian-soft)',
                  color: 'var(--ink-primary)'
                }}
              >
                {aiError}
              </div>
            )}

            {/* TAB 1: AI REFLECTION SYNTHESIS */}
            {studioTab === 'synthesis' && (
              <>
                {!settings.ai.enabled ? (
                  <div className="py-6 max-w-[660px] space-y-4">
                    <h3 className="font-serif-editorial text-[26px] leading-snug text-[var(--ink-primary)]">
                      Turn your recorded hours into quiet, lucid reflections.
                    </h3>
                    <p className="text-[13.5px] leading-[1.8] text-[var(--ink-secondary)]">
                      Connect <strong className="font-medium text-[var(--ink-primary)]">DeepSeek</strong>, local{' '}
                      <strong className="font-medium text-[var(--ink-primary)]">Ollama</strong>, or your own API key in Settings.
                      Nothing is ever transmitted automatically—Daymark only synthesizes when you click the button.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveView('settings')}
                      className="px-4 py-2.5 rounded-xl text-xs font-medium cursor-pointer"
                      style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                    >
                      Connect DeepSeek / AI in Settings
                    </button>
                  </div>
                ) : aiLoading ? (
                  <div className="py-10 flex flex-col items-center justify-center text-center space-y-3">
                    <RefreshCw size={20} className="animate-spin" style={{ color: 'var(--accent-meridian)' }} />
                    <p className="font-italic-editorial text-[20px] text-[var(--ink-primary)]">
                      Reading {rangeSpan.label} carefully…
                    </p>
                    <p className="text-xs text-[var(--ink-tertiary)]">
                      Distilling your recorded traces with {settings.ai.model}
                    </p>
                  </div>
                ) : aiResult ? (
                  <div className="space-y-6">
                    {/* Magazine Lead Summary */}
                    <div className="max-w-[780px] space-y-2">
                      <div className="font-mono-horology text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-tertiary)]">
                        Editorial Synthesis · {rangeSpan.label}
                      </div>
                      <EditorialMarkdown content={aiResult.summary} />
                    </div>

                    {/* Numbered Editorial Pattern Cards (01 / 02 / 03) */}
                    {aiResult.patterns.length > 0 && (
                      <div className="space-y-2.5">
                        <div className="font-mono-horology text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-tertiary)]">
                          Noticed Patterns
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                          {aiResult.patterns.map((pattern, idx) => (
                            <div
                              key={idx}
                              className="p-4 rounded-xl border space-y-2"
                              style={{
                                backgroundColor: 'var(--bg-elevated)',
                                borderColor: 'var(--border-hairline)'
                              }}
                            >
                              <div
                                className="font-mono-horology text-[11px] font-medium"
                                style={{ color: 'var(--accent-meridian)' }}
                              >
                                {String(idx + 1).padStart(2, '0')}
                              </div>
                              <p className="text-[13px] leading-[1.7] text-[var(--ink-primary)]/90 selectable">
                                {pattern}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Closing Editorial Pull-Quote + Save Action */}
                    <div
                      className="pt-5 border-t flex flex-wrap items-center justify-between gap-4"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <blockquote
                        className="pl-4 py-0.5 border-l-2 font-italic-editorial text-[20px] leading-snug text-[var(--ink-primary)] max-w-[680px] selectable"
                        style={{ borderColor: 'var(--accent-meridian)' }}
                      >
                        “{aiResult.encouragement}”
                      </blockquote>

                      <button
                        type="button"
                        onClick={() => void handleSaveSynthesis()}
                        className="shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-medium hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
                      >
                        {savedFlag ? <Check size={13} className="text-[#5C7C66]" /> : <BookOpen size={13} />}
                        <span>{savedFlag ? 'Saved to Daily Journal' : `Save into ${selectedDate}`}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="py-5 flex flex-wrap items-center justify-between gap-5">
                    <div className="max-w-[620px] space-y-1.5">
                      <h3 className="font-serif-editorial text-[24px] leading-snug text-[var(--ink-primary)]">
                        Ready to reflect on {rangeSpan.label}.
                      </h3>
                      <p className="text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                        Click <strong className="font-medium text-[var(--ink-primary)]">Synthesize Reflection</strong> to generate a calm editorial overview, three rhythm patterns, and a closing note you can archive directly into your local JSON journal.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={days.length === 0}
                      onClick={() => void handleSynthesizeAI()}
                      className="flex items-center gap-2 px-5 py-3 rounded-xl text-[13px] font-medium disabled:opacity-40 cursor-pointer"
                      style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                    >
                      <Sparkles size={14} />
                      <span>Synthesize Reflection</span>
                    </button>
                  </div>
                )}
              </>
            )}

            {/* TAB 2: ASK YOUR ARCHIVE */}
            {studioTab === 'ask' && (
              <div className="space-y-5">
                {!settings.ai.enabled ? (
                  <div className="py-4 space-y-3">
                    <p className="text-[13.5px] text-[var(--ink-secondary)]">
                      Enable DeepSeek, Ollama, or your BYOK provider in Settings to have conversations directly with your local life archive.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveView('settings')}
                      className="px-4 py-2 rounded-xl text-xs font-medium cursor-pointer"
                      style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                    >
                      Open AI Settings
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Spacious Question Composer */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        void handleAskArchive()
                      }}
                      className="flex items-center gap-3 px-4 py-3 rounded-2xl border focus-within:border-[var(--border-strong)] transition-colors"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-hairline)'
                      }}
                    >
                      <input
                        value={askInput}
                        onChange={(e) => setAskInput(e.target.value)}
                        placeholder={`Ask about ${rangeSpan.label} in English or 中文 — e.g. "What gave me the steadiest energy this week?"`}
                        className="flex-1 bg-transparent text-[13.5px] outline-none selectable"
                      />
                      <button
                        type="submit"
                        disabled={!askInput.trim() || askLoading}
                        className="shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium disabled:opacity-35 cursor-pointer"
                        style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                      >
                        <Send size={12} />
                        <span>{askLoading ? 'Thinking…' : 'Ask'}</span>
                      </button>
                    </form>

                    {/* Thoughtful One-Click Starters */}
                    <div className="flex flex-wrap gap-2">
                      {STARTER_PROMPTS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          disabled={askLoading}
                          onClick={() => void handleAskArchive(q)}
                          className="px-3 py-1.5 rounded-full border text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer disabled:opacity-40"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        >
                          {q}
                        </button>
                      ))}
                    </div>

                    {/* Spacious Multi-Turn Editorial Q&A Feed */}
                    {qaHistory.length > 0 && (
                      <div className="space-y-4 pt-2">
                        {qaHistory.map((turn) => (
                          <article
                            key={turn.id}
                            className="p-5 rounded-2xl border space-y-4"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-hairline)'
                            }}
                          >
                            <div className="flex items-start justify-between gap-4 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
                              <h4 className="font-serif-editorial text-[19px] leading-snug text-[var(--ink-primary)]">
                                {turn.question}
                              </h4>
                              <button
                                type="button"
                                onClick={() =>
                                  void saveTextToDailyReflection(
                                    `## ${turn.question}\n\n${turn.answer}`
                                  )
                                }
                                className="shrink-0 text-[11px] font-medium px-2.5 py-1 rounded-lg border hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                                style={{ borderColor: 'var(--border-hairline)' }}
                              >
                                Archive to Journal
                              </button>
                            </div>
                            <div className="max-w-[780px]">
                              <EditorialMarkdown content={turn.answer} />
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* TAB 3: MONTHLY AI GROWTH LETTER */}
            {studioTab === 'letter' && (
              <div className="space-y-5">
                {!settings.ai.enabled ? (
                  <div className="py-4 space-y-3">
                    <p className="text-[13.5px] text-[var(--ink-secondary)]">
                      Enable DeepSeek, Ollama, or your BYOK provider in Settings to receive an intimate editorial growth letter reflecting on your month.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveView('settings')}
                      className="px-4 py-2 rounded-xl text-xs font-medium cursor-pointer"
                      style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                    >
                      Configure AI in Settings
                    </button>
                  </div>
                ) : letterLoading ? (
                  <div className="py-10 flex flex-col items-center justify-center text-center space-y-3">
                    <RefreshCw size={20} className="animate-spin" style={{ color: 'var(--accent-meridian)' }} />
                    <p className="font-italic-editorial text-[20px] text-[var(--ink-primary)]">
                      Composing your monthly letter…
                    </p>
                  </div>
                ) : monthlyLetter ? (
                  <div className="space-y-5">
                    <div
                      className="p-6 sm:p-7 rounded-2xl border max-w-[780px]"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-hairline)'
                      }}
                    >
                      <EditorialMarkdown content={monthlyLetter} />
                    </div>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => void saveTextToDailyReflection(monthlyLetter)}
                        className="px-4 py-2 rounded-xl border text-xs font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        Save into {selectedDate} Journal
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleGenerateLetter()}
                        className="px-3.5 py-2 rounded-xl text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        Rewrite Letter
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="py-5 flex flex-wrap items-center justify-between gap-5">
                    <div className="max-w-[620px] space-y-1.5">
                      <h3 className="font-serif-editorial text-[24px] leading-snug text-[var(--ink-primary)]">
                        A quiet letter from {selectedDate.slice(0, 7)}.
                      </h3>
                      <p className="text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                        Reads this month’s headlines, recorded hours, and Horizons progress to compose a personal growth letter noticing steady progress you might overlook day to day.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleGenerateLetter()}
                      className="flex items-center gap-2 px-5 py-3 rounded-xl text-[13px] font-medium cursor-pointer"
                      style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-surface)' }}
                    >
                      <Feather size={14} />
                      <span>Write Monthly Letter</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: DAILY JOURNAL REFLECTION (READ / EDIT MODE) */}
            {studioTab === 'journal' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-mono-horology text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-tertiary)]">
                      {formatEditorialDate(selectedDate)}
                    </div>
                    {day?.headline && (
                      <div className="font-italic-editorial text-[19px] text-[var(--ink-primary)] mt-0.5">
                        {day.headline}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <div
                      className="flex items-center p-0.5 rounded-lg border text-xs"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                    >
                      <button
                        type="button"
                        onClick={() => setReflectionMode('read')}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer"
                        style={{
                          backgroundColor: reflectionMode === 'read' ? 'var(--bg-surface)' : 'transparent',
                          color: reflectionMode === 'read' ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                        }}
                      >
                        <BookOpen size={12} />
                        <span>Read</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setReflectionMode('edit')}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer"
                        style={{
                          backgroundColor: reflectionMode === 'edit' ? 'var(--bg-surface)' : 'transparent',
                          color: reflectionMode === 'edit' ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                        }}
                      >
                        <Edit3 size={12} />
                        <span>Edit</span>
                      </button>
                    </div>
                  </div>
                </div>

                {reflectionMode === 'read' && reflectionDraft.trim() ? (
                  <div
                    className="p-6 rounded-2xl border max-w-[780px]"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-hairline)'
                    }}
                  >
                    <EditorialMarkdown content={reflectionDraft} />
                  </div>
                ) : (
                  <textarea
                    value={reflectionDraft}
                    onChange={(e) => setReflectionDraft(e.target.value)}
                    onBlur={() => {
                      if (reflectionDraft !== (day?.reflection || '')) {
                        void updateReflection(reflectionDraft)
                      }
                    }}
                    rows={8}
                    placeholder="Write your reflection for this day (Markdown supported: ## headings, **bold**, - bullets, > quotes)..."
                    className="w-full p-5 rounded-2xl border text-[14px] leading-[1.8] outline-none resize-y selectable focus:border-[var(--border-strong)]"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-hairline)'
                    }}
                  />
                )}
              </div>
            )}
          </div>
        </section>

        {/* ─── 2. KPI TELEMETRY STRIP ─────────────────────────────────────── */}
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
              sub: 'derived passively from categories'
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
              <div className="text-[10.5px] uppercase tracking-[0.08em] font-medium text-[var(--ink-tertiary)]">
                {kpi.label}
              </div>
              <div className="mt-2 font-mono-horology text-[21px] font-medium text-[var(--ink-primary)] leading-tight">
                {kpi.value}
              </div>
              <div className="mt-1 text-[11px] text-[var(--ink-secondary)]">{kpi.sub}</div>
            </div>
          ))}
        </div>

        {/* ─── 3. CIRCADIAN ENERGY CURVE ──────────────────────────────────── */}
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
              <h2 className="font-serif-editorial text-[21px] leading-none text-[var(--ink-primary)]">
                Circadian Energy Curve
              </h2>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Automatically averaged from your category energy signatures across 24 hours — no manual scoring needed.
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

              <text x={PAD_L - 8} y={PAD_T + 8} textAnchor="end" fontSize="9.5" fill="var(--ink-tertiary)" fontFamily="IBM Plex Mono, monospace">
                High
              </text>
              <text x={PAD_L - 8} y={zeroY + 3} textAnchor="end" fontSize="9.5" fill="var(--ink-tertiary)" fontFamily="IBM Plex Mono, monospace">
                Calm
              </text>
              <text x={PAD_L - 8} y={H - PAD_B - 2} textAnchor="end" fontSize="9.5" fill="var(--ink-tertiary)" fontFamily="IBM Plex Mono, monospace">
                Low
              </text>

              <line
                x1={PAD_L}
                y1={zeroY}
                x2={W - PAD_R}
                y2={zeroY}
                stroke="var(--border-strong)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />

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

        {/* ─── 3.5 30-DAY MOMENTUM & 7-DAY MOVING AVERAGE TRENDLINE ──────── */}
        {trendAnalytics.momentumTrend.length >= 2 && (() => {
          const pts = trendAnalytics.momentumTrend
          const maxM = Math.max(360, ...pts.map((p) => p.totalMinutes))
          const tw = 680
          const th = 164
          const pl = 42
          const pr = 16
          const ptTop = 16
          const pb = 26
          const pw = tw - pl - pr
          const ph = th - ptTop - pb
          const stepX = pw / Math.max(1, pts.length - 1)

          const avgTotalPts = pts.map((p, idx) => ({
            x: pl + idx * stepX,
            y: ptTop + ph - (p.movingAvgTotal / maxM) * ph
          }))
          const avgFocusPts = pts.map((p, idx) => ({
            x: pl + idx * stepX,
            y: ptTop + ph - (p.movingAvgFocus / maxM) * ph
          }))

          return (
            <div
              className="p-5 rounded-2xl border space-y-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                boxShadow: 'var(--shadow-subtle)'
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif-editorial text-[21px] leading-none text-[var(--ink-primary)]">
                    30-Day Momentum & 7-Day Moving Average
                  </h2>
                  <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                    Daily logged volume with smooth 7-day rolling averages for total steadiness and deep focus.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-[11px] font-mono-horology text-[var(--ink-secondary)]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-[2px] rounded-full" style={{ backgroundColor: 'var(--accent-meridian)' }} />
                    7d Avg Total
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-[2px] rounded-full" style={{ backgroundColor: '#4F6D8A' }} />
                    7d Avg Focus
                  </span>
                </div>
              </div>

              <svg viewBox={`0 0 ${tw} ${th}`} className="w-full h-auto max-h-[180px]">
                {[0, 0.5, 1].map((frac) => {
                  const y = ptTop + ph - frac * ph
                  return (
                    <g key={frac}>
                      <line x1={pl} y1={y} x2={tw - pr} y2={y} stroke="var(--border-hairline)" strokeWidth="1" />
                      <text
                        x={pl - 8}
                        y={y + 3}
                        textAnchor="end"
                        fontSize="9.5"
                        fill="var(--ink-tertiary)"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {`${Math.round((maxM * frac) / 60)}h`}
                      </text>
                    </g>
                  )
                })}

                {/* Daily translucent bars */}
                {pts.map((p, idx) => {
                  const x = pl + idx * stepX
                  const barW = Math.max(4, Math.min(14, stepX * 0.55))
                  const h = (p.totalMinutes / maxM) * ph
                  return (
                    <rect
                      key={p.date}
                      x={x - barW / 2}
                      y={ptTop + ph - h}
                      width={barW}
                      height={Math.max(1.5, h)}
                      rx="2"
                      fill="var(--bg-muted)"
                      opacity="0.7"
                    >
                      <title>{`${p.date}: ${formatDuration(p.totalMinutes)} total · ${formatDuration(p.focusMinutes)} focus`}</title>
                    </rect>
                  )
                })}

                {/* 7-day rolling focus line */}
                <path
                  d={buildSmoothPath(avgFocusPts)}
                  fill="none"
                  stroke="#4F6D8A"
                  strokeWidth="2"
                  strokeLinecap="round"
                />

                {/* 7-day rolling total steadiness line */}
                <path
                  d={buildSmoothPath(avgTotalPts)}
                  fill="none"
                  stroke="var(--accent-meridian)"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                />

                {/* Start & End date captions */}
                <text x={pl} y={th - 6} fontSize="9.5" fill="var(--ink-tertiary)" fontFamily="IBM Plex Mono, monospace">
                  {pts[0].date.slice(5)}
                </text>
                <text
                  x={tw - pr}
                  y={th - 6}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="var(--ink-tertiary)"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {pts[pts.length - 1].date.slice(5)}
                </text>
              </svg>
            </div>
          )
        })()}

        {/* ─── 4. TIME BY CATEGORY & DAILY RHYTHM ─────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <h2 className="font-serif-editorial text-[21px] leading-none text-[var(--ink-primary)]">
              Time by Category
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

          <div
            className="p-5 rounded-2xl border space-y-4 flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <h2 className="font-serif-editorial text-[21px] leading-none text-[var(--ink-primary)]">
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
      </div>
    </div>
  )
}
