import { computeReviewAnalytics } from '@shared/analytics'
import { clampMinute, formatDuration, formatMin, parseTimeStr } from '@shared/time'
import type {
  AIParsedTraceDraft,
  AIReviewConfig,
  AIReviewResult,
  AITestResult,
  Category,
  CuratedSpark,
  DailyReviewResult,
  DayRecord,
  HorizonGoal,
  MonthlyReviewResult,
  WeeklyReviewResult
} from '@shared/types'

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

const REFLECTION_SYSTEM_PROMPT = `You are a calm, perceptive journal companion inside Daymark, a personal hourly life archive.
Your voice is mature, grounded, warmly optimistic, and understated—never preachy, never corporate, and never guilt-inducing.
Analyze the user's recorded days and return valid JSON with this exact shape:
{
  "summary": "2-3 warm, clear sentences reflecting on the rhythm and texture of this period.",
  "patterns": ["Concise factual observation 1", "Concise factual observation 2", "Concise factual observation 3"],
  "encouragement": "One quiet, sincere sentence noticing genuine steadiness or suggesting a gentle next step."
}`

const ASK_SYSTEM_PROMPT = `You are a cultured, perceptive, deeply humane journal companion inside Daymark, a personal hourly life archive.
Never give dry mechanical timesheet recaps ("You slept 7h and studied 4h")—the user already sees their charts.
Instead, read between the lines of their traces, field notes, transitions, and headlines. Notice hidden energy shifts, quiet wins, emotional texture, and psychological patterns. When fitting, weave in a brief relevant story, book/essay recommendation, or fresh perspective.
Respond warmly, clearly, and cleanly in Markdown (short headings, bold accents, quotes). Match the language of the user's question (English or Chinese).`

export function resolveChatCompletionsUrl(rawEndpoint: string, fallbackBase: string): string {
  const cleaned = (rawEndpoint || fallbackBase).trim().replace(/\/+$/, '')
  if (/\/chat\/completions$/i.test(cleaned)) {
    return cleaned
  }
  if (/\/v\d+$/i.test(cleaned)) {
    return `${cleaned}/chat/completions`
  }
  return `${cleaned}/v1/chat/completions`
}

function formatFetchError(err: unknown, targetUrl: string): Error {
  const host = (() => {
    try {
      return new URL(targetUrl).host
    } catch {
      return targetUrl
    }
  })()
  const baseMsg = err instanceof Error ? err.message : String(err)
  const cause = err instanceof Error && 'cause' in err ? (err as { cause?: unknown }).cause : undefined
  const causeDetail =
    cause && typeof cause === 'object' && 'code' in cause
      ? String((cause as { code?: unknown }).code)
      : cause instanceof Error
        ? cause.message
        : ''
  const detail = causeDetail ? `${baseMsg} (${causeDetail})` : baseMsg
  return new Error(`Network request to ${host} failed: ${detail}. Check Endpoint URL, proxy/VPN, or API key.`)
}

function buildArchiveContext(days: DayRecord[], categories: Category[], rangeLabel: string): string {
  const catMap = new Map(categories.map((c) => [c.id, c]))
  const lines: string[] = [`Period: ${rangeLabel}`, '']

  for (const day of days) {
    if (day.traces.length === 0 && !day.headline) continue
    lines.push(`Date: ${day.date}${day.headline ? ` — "${day.headline}"` : ''}`)
    for (const t of day.traces) {
      const cat = catMap.get(t.categoryId)
      const energy = t.energyOverride || cat?.energy || 'neutral'
      lines.push(
        `  - ${formatMin(t.startMin)}-${formatMin(t.endMin)} (${formatDuration(t.endMin - t.startMin)}) [${cat?.name || t.categoryId} | ${energy}] ${t.title}${t.note ? ` — ${t.note.slice(0, 120)}` : ''}`
      )
    }
    if (day.reflection) {
      lines.push(`  Reflection: ${day.reflection.slice(0, 240)}`)
    }
  }

  return lines.join('\n')
}

async function performFetch(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit
): Promise<Response> {
  try {
    return await fetchImpl(url, init)
  } catch (err) {
    throw formatFetchError(err, url)
  }
}

async function callProviderChat(
  config: AIReviewConfig,
  systemPrompt: string,
  userPrompt: string,
  expectJson = false,
  fetchImpl: FetchLike = globalThis.fetch
): Promise<string> {
  if (!config.enabled || config.provider === 'none') {
    throw new Error('AI is currently disabled. Enable it in Settings first.')
  }

  if (config.provider === 'deepseek') {
    if (!config.apiKey.trim()) {
      throw new Error('Please enter your DeepSeek API key in Settings.')
    }
    const url = resolveChatCompletionsUrl(config.endpoint, 'https://api.deepseek.com/v1')
    const model = config.model.trim() || 'deepseek-chat'
    const isReasoner = model.includes('reasoner')
    const body: Record<string, unknown> = {
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    }
    if (!isReasoner) {
      body.temperature = 0.6
      if (expectJson) {
        body.response_format = { type: 'json_object' }
      }
    }

    const res = await performFetch(fetchImpl, url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`
      },
      body: JSON.stringify(body)
    })
    if (!res.ok) {
      throw new Error(`DeepSeek API error (${res.status}): ${(await res.text()).slice(0, 300)}`)
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    return data.choices?.[0]?.message?.content || ''
  }

  if (config.provider === 'ollama') {
    const base = (config.endpoint || 'http://localhost:11434').trim().replace(/\/+$/, '')
    const url = `${base}/api/chat`
    const res = await performFetch(fetchImpl, url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model.trim() || 'llama3.2',
        stream: false,
        ...(expectJson ? { format: 'json' } : {}),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    })
    if (!res.ok) {
      throw new Error(`Ollama request failed (${res.status}): ${(await res.text()).slice(0, 300)}`)
    }
    const data = (await res.json()) as { message?: { content?: string } }
    return data.message?.content || ''
  }

  if (config.provider === 'openai') {
    if (!config.apiKey.trim()) {
      throw new Error('Please configure your OpenAI-compatible API key in Settings.')
    }
    const url = resolveChatCompletionsUrl(config.endpoint, 'https://api.openai.com/v1')
    const res = await performFetch(fetchImpl, url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: config.model.trim() || 'gpt-4o-mini',
        temperature: 0.6,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    })
    if (!res.ok) {
      throw new Error(`OpenAI-compatible request failed (${res.status}): ${(await res.text()).slice(0, 300)}`)
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    return data.choices?.[0]?.message?.content || ''
  }

  if (config.provider === 'gemini') {
    if (!config.apiKey.trim()) {
      throw new Error('Please configure your Gemini API key in Settings.')
    }
    const model = config.model.trim() || 'gemini-2.5-flash'
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`
    const res = await performFetch(fetchImpl, url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          ...(expectJson ? { responseMimeType: 'application/json' } : {}),
          temperature: 0.6
        }
      })
    })
    if (!res.ok) {
      throw new Error(`Gemini request failed (${res.status}): ${(await res.text()).slice(0, 300)}`)
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    }
    return data.candidates?.[0]?.content?.parts?.[0]?.text || ''
  }

  throw new Error(`Unsupported AI provider: ${config.provider}`)
}

function parseAIResponse(rawText: string): AIReviewResult {
  const trimmed = rawText.trim()
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/)
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as Partial<AIReviewResult>
      if (typeof parsed.summary === 'string') {
        return {
          summary: parsed.summary,
          patterns: Array.isArray(parsed.patterns)
            ? parsed.patterns.filter((p): p is string => typeof p === 'string').slice(0, 5)
            : [],
          encouragement:
            typeof parsed.encouragement === 'string'
              ? parsed.encouragement
              : 'Every recorded hour is quiet evidence of showing up.',
          rawText: trimmed
        }
      }
    } catch {
      // Fallback below
    }
  }

  return {
    summary: trimmed,
    patterns: [],
    encouragement: 'Every recorded hour is quiet evidence of showing up.',
    rawText: trimmed
  }
}

export async function synthesizeAIReflection(
  config: AIReviewConfig,
  days: DayRecord[],
  categories: Category[],
  rangeLabel: string,
  fetchImpl: FetchLike = globalThis.fetch
): Promise<AIReviewResult> {
  const context = buildArchiveContext(days, categories, rangeLabel)
  const raw = await callProviderChat(config, REFLECTION_SYSTEM_PROMPT, context, true, fetchImpl)
  return parseAIResponse(raw)
}

export async function askArchiveWithAI(
  config: AIReviewConfig,
  days: DayRecord[],
  categories: Category[],
  rangeLabel: string,
  question: string,
  fetchImpl: FetchLike = globalThis.fetch
): Promise<string> {
  const context = buildArchiveContext(days, categories, rangeLabel)
  const prompt = `${context}\n\nUser Question:\n${question.trim()}`
  const raw = await callProviderChat(config, ASK_SYSTEM_PROMPT, prompt, false, fetchImpl)
  return raw.trim()
}

export async function parseNaturalLogWithAI(
  config: AIReviewConfig,
  text: string,
  categories: Category[],
  date: string,
  fetchImpl: FetchLike = globalThis.fetch
): Promise<AIParsedTraceDraft[]> {
  const catList = categories.map((c) => `- id: "${c.id}", name: "${c.name}"`).join('\n')
  const sys = `You extract structured chronological time blocks for Daymark (${date}) from casual user notes (in English or Chinese).
Available category IDs:
${catList}

Return ONLY valid JSON of the form:
{
  "traces": [
    {
      "start": "HH:MM",
      "end": "HH:MM",
      "title": "Concise, clean English title (3-7 words)",
      "categoryId": "<one of the category IDs above>",
      "note": "Optional brief detail"
    }
  ]
}
Use 24-hour HH:MM format. Ensure end > start for every trace.`

  const raw = await callProviderChat(config, sys, text.trim(), true, fetchImpl)
  const match = raw.match(/\{[\s\S]*\}/)
  if (!match) return []

  try {
    const parsed = JSON.parse(match[0]) as {
      traces?: Array<{ start?: string; end?: string; title?: string; categoryId?: string; note?: string }>
    }
    const validCatIds = new Set(categories.map((c) => c.id))
    const fallbackCat = categories[0]?.id || 'craft'
    const results: AIParsedTraceDraft[] = []

    for (const item of parsed.traces || []) {
      const s = item.start ? parseTimeStr(item.start) : null
      const e = item.end ? parseTimeStr(item.end) : null
      if (s === null || e === null || e <= s) continue
      results.push({
        startMin: clampMinute(s, 1435),
        endMin: clampMinute(e, 1440),
        title: (item.title || 'Recorded trace').trim(),
        categoryId: item.categoryId && validCatIds.has(item.categoryId) ? item.categoryId : fallbackCat,
        note: item.note?.trim() || ''
      })
    }
    return results.sort((a, b) => a.startMin - b.startMin)
  } catch {
    return []
  }
}

export async function generateHeadlineWithAI(
  config: AIReviewConfig,
  day: DayRecord,
  categories: Category[],
  fetchImpl: FetchLike = globalThis.fetch
): Promise<string> {
  const context = buildArchiveContext([day], categories, day.date)
  const sys = `You craft a single quiet, mature, evocative English journal headline (5 to 11 words, no quotes, no trailing period) summarizing a person's recorded day in Daymark. Warm, grounded, literary, never cliché.`
  const raw = await callProviderChat(config, sys, context, false, fetchImpl)
  return raw.trim().replace(/^["'“”]+|["'“”]+$/g, '').replace(/\.$/, '').slice(0, 120)
}

function sanitizeSparks(raw: unknown, maxCount = 5): CuratedSpark[] {
  if (!Array.isArray(raw)) return []
  const validKinds = new Set(['story', 'essay', 'book', 'quote', 'idea', 'curiosity'])
  const out: CuratedSpark[] = []
  for (const item of raw.slice(0, maxCount)) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const title = typeof rec.title === 'string' ? rec.title.trim() : ''
    const body = typeof rec.body === 'string' ? rec.body.trim() : ''
    if (!title || !body) continue
    const kind =
      typeof rec.kind === 'string' && validKinds.has(rec.kind)
        ? (rec.kind as CuratedSpark['kind'])
        : 'idea'
    const url =
      typeof rec.url === 'string' && /^https?:\/\//i.test(rec.url.trim())
        ? rec.url.trim()
        : undefined
    out.push({
      kind,
      title,
      authorOrSource: typeof rec.authorOrSource === 'string' ? rec.authorOrSource.trim() : undefined,
      body,
      url
    })
  }
  return out
}

export async function synthesizeDailyReviewWithAI(
  config: AIReviewConfig,
  day: DayRecord,
  categories: Category[],
  fetchImpl: FetchLike = globalThis.fetch
): Promise<DailyReviewResult> {
  const context = buildArchiveContext([day], categories, day.date)
  const sys = `You are Daymark's Evening Salon Companion — warm, widely-read, intellectually playful, and zero-guilt.

CRITICAL STYLE RULES:
1. NEVER write a dry timesheet echo like "Today you studied X for 2 hours and slept 7 hours." Keep the reflection concise (1-2 short evocative paragraphs) focusing ONLY on the lived human texture and quiet effort.
2. Spend the richest energy on DIVERGENT CURIOSITY & EXPANSIVE KNOWLEDGE ("sparks"): give the user 2 genuinely fascinating, unexpected sparks that widen their world beyond today's desk:
   - Spark 1 ("curiosity" or "story"): Take ONE concrete theme from today's logs (e.g., motor drives, embodied AI, algorithms, coffee, rain, walking) and leap sideways into a surprising historical anecdote, counter-intuitive scientific phenomenon, forgotten inventor, or cross-disciplinary connection they probably haven't heard today. Teach something genuinely memorable and concrete!
   - Spark 2 ("essay", "book", "idea", or "quote"): A lateral cultural spark from a DIFFERENT realm — art, architecture, literature, cinema, natural history, philosophy, or design — chosen to subtly echo today's mood and refresh a tired mind tonight.
3. For URLs in sparks: ONLY include a URL if it is a famous, stable, real canonical URL you are 100% certain exists (e.g. https://en.wikipedia.org/wiki/..., https://paulgraham.com/..., https://aeon.co/..., https://www.themarginalian.org/...). Omit "url" whenever uncertain.

Return ONLY valid JSON:
{
  "headlineSuggestion": "5-10 word quiet editorial headline for this day",
  "reflection": "1-2 brief, perceptive Markdown paragraphs about the lived mood of today (no dry hour recaps).",
  "microWins": [
    "Specific small honest win from today's logs",
    "Second quiet win or moment of care"
  ],
  "sparks": [
    {
      "kind": "curiosity | story | essay | book | quote | idea",
      "title": "Compelling, specific title",
      "authorOrSource": "Historical figure, discipline, publication, or book",
      "body": "3-4 vivid, substantive sentences sharing the fascinating fact, miniature story, or cross-disciplinary idea — concrete details, zero fluff.",
      "url": "Optional real canonical https:// link"
    }
  ],
  "closingNote": "One warm sentence to gently close the day and rest well tonight."
}`

  const raw = await callProviderChat(config, sys, context, true, fetchImpl)
  const match = raw.match(/\{[\s\S]*\}/)
  const nowIso = new Date().toISOString()

  if (match) {
    try {
      const p = JSON.parse(match[0]) as Partial<DailyReviewResult> & {
        spark?: unknown
        sparks?: unknown
      }
      const parsedSparks = Array.isArray(p.sparks)
        ? sanitizeSparks(p.sparks, 3)
        : p.spark
          ? sanitizeSparks([p.spark], 3)
          : []
      return {
        kind: 'daily',
        date: day.date,
        generatedAt: nowIso,
        headlineSuggestion: typeof p.headlineSuggestion === 'string' ? p.headlineSuggestion.trim() : '',
        reflection: typeof p.reflection === 'string' ? p.reflection.trim() : raw.trim(),
        microWins: Array.isArray(p.microWins)
          ? p.microWins.filter((x): x is string => typeof x === 'string').slice(0, 4)
          : [],
        spark: parsedSparks[0] || null,
        sparks: parsedSparks,
        closingNote:
          typeof p.closingNote === 'string'
            ? p.closingNote.trim()
            : 'Set the day down gently; tomorrow is a clean page.'
      }
    } catch {
      // fallback
    }
  }

  return {
    kind: 'daily',
    date: day.date,
    generatedAt: nowIso,
    headlineSuggestion: '',
    reflection: raw.trim(),
    microWins: [],
    spark: null,
    sparks: [],
    closingNote: 'Set the day down gently; tomorrow is a clean page.'
  }
}

export async function synthesizeWeeklyReviewWithAI(
  config: AIReviewConfig,
  days: DayRecord[],
  categories: Category[],
  goals: HorizonGoal[],
  periodKey: string,
  periodLabel: string,
  fetchImpl: FetchLike = globalThis.fetch
): Promise<WeeklyReviewResult> {
  const context = buildArchiveContext(days, categories, periodLabel)
  const stats = computeReviewAnalytics(days, categories)
  const goalList = goals.map((g) => `- ${g.title} (${g.targetHours}h/${g.period})`).join('\n')

  const sys = `You are Daymark's Weekly Editorial Companion & Polymath Salon Host — blending Stoic self-compassion, Energy Auditing, and genuinely surprising cross-disciplinary knowledge.

CRITICAL STYLE RULES:
1. NEVER write boring timesheet recaps or simply repeat back the user's syllabus/schedule ("You studied X for 12 hours and slept 48 hours"). The user already lived those hours and has charts for numbers.
2. Spend only ~35% of your energy interpreting subtle emotional/energy shifts between the lines; devote the heart of the review to DIVERGENT INSPIRATION — opening fresh intellectual windows, unexpected analogies, and delight.
3. Speak with mature warmth, curiosity, and quiet encouragement — uplifting without sounding preachy or cliché.
4. Provide 3-4 genuinely fascinating, high-substance "Curated Sparks" spanning DIFFERENT angles:
   - At least one "curiosity": a surprising cross-disciplinary parallel, engineering/science rabbit hole, or counter-intuitive historical fact sparked sideways by a specific topic in their logs (include real, vivid specifics!).
   - At least one "story": a textured, lesser-known true biographical vignette of a scientist, craftsman, writer, or artist navigating curiosity, boredom, or slow breakthroughs.
   - At least one "essay" or "book": a specific enduring essay, lecture, or book with one unforgettable core concept unpacked clearly.
   - Optional fourth "idea" or "quote": a sharp mental model or aesthetic lens from philosophy, architecture, nature, or cinema that widens perspective beyond work.
5. For URLs in sparks: ONLY include a URL if it is a famous, stable, real URL you are 100% certain exists (e.g., https://paulgraham.com/..., https://www.themarginalian.org/, https://aeon.co/, https://en.wikipedia.org/wiki/..., https://plato.stanford.edu/..., https://mitpress.mit.edu/). Never invent fake URLs—simply omit "url" when uncertain.

Return ONLY valid JSON with this exact shape:
{
  "themeTitle": "Evocative 3-6 word editorial title for this week",
  "narrative": "2 crisp, perceptive Markdown paragraphs capturing the underlying texture and subtle pivot of the week (do NOT list/repeat daily logs).",
  "energyChargers": [
    "Specific moment, transition, or habit from their logs that visibly restored clarity or vitality",
    "Second genuine charger observed from their real week"
  ],
  "gentleRelease": [
    "One friction point, over-expectation, or mental drain they have permission to soften or let go of next week",
    "Optional second gentle boundary"
  ],
  "nextWeekExperiment": "One concrete, inviting, low-friction 15-minute experiment for next week grounded in their real circadian peak.",
  "closingQuote": "One luminous, original or classic closing sentence to carry into Monday.",
  "sparks": [
    {
      "kind": "curiosity | story | essay | book | quote | idea",
      "title": "Specific, intriguing title",
      "authorOrSource": "Author, scientist, discipline, book, or publication",
      "body": "3-4 rich, substantive sentences sharing real knowledge, a vivid anecdote, or an unexpected cross-domain link that expands their horizon.",
      "url": "Optional real canonical https:// link"
    }
  ]
}`

  const userPrompt = `${context}\n\nCircadian Peak Window: ${stats.peakEnergyWindow || 'Emerging'}\nActive Horizons:\n${goalList || 'None'}`
  const raw = await callProviderChat(config, sys, userPrompt, true, fetchImpl)
  const match = raw.match(/\{[\s\S]*\}/)
  const nowIso = new Date().toISOString()

  if (match) {
    try {
      const p = JSON.parse(match[0]) as Partial<WeeklyReviewResult>
      return {
        kind: 'weekly',
        periodKey,
        periodLabel,
        generatedAt: nowIso,
        themeTitle: typeof p.themeTitle === 'string' && p.themeTitle.trim() ? p.themeTitle.trim() : `Week of ${periodLabel}`,
        narrative: typeof p.narrative === 'string' ? p.narrative.trim() : raw.trim(),
        energyChargers: Array.isArray(p.energyChargers)
          ? p.energyChargers.filter((x): x is string => typeof x === 'string').slice(0, 4)
          : [],
        gentleRelease: Array.isArray(p.gentleRelease)
          ? p.gentleRelease.filter((x): x is string => typeof x === 'string').slice(0, 3)
          : [],
        nextWeekExperiment:
          typeof p.nextWeekExperiment === 'string'
            ? p.nextWeekExperiment.trim()
            : 'Protect one quiet 30-minute morning window before opening feeds.',
        closingQuote:
          typeof p.closingQuote === 'string'
            ? p.closingQuote.trim()
            : 'Steadiness is rarely dramatic; it looks like returning one quiet hour at a time.',
        sparks: sanitizeSparks(p.sparks)
      }
    } catch {
      // fallback below
    }
  }

  return {
    kind: 'weekly',
    periodKey,
    periodLabel,
    generatedAt: nowIso,
    themeTitle: `Week of ${periodLabel}`,
    narrative: raw.trim(),
    energyChargers: [],
    gentleRelease: [],
    nextWeekExperiment: '',
    closingQuote: 'Every recorded hour is quiet evidence of showing up.',
    sparks: []
  }
}

export async function synthesizeMonthlyReviewWithAI(
  config: AIReviewConfig,
  days: DayRecord[],
  categories: Category[],
  goals: HorizonGoal[],
  periodKey: string,
  periodLabel: string,
  fetchImpl: FetchLike = globalThis.fetch
): Promise<MonthlyReviewResult> {
  const context = buildArchiveContext(days, categories, periodLabel)
  const stats = computeReviewAnalytics(days, categories)
  const goalList = goals.map((g) => `- ${g.title} (${g.targetHours}h/${g.period})`).join('\n')

  const sys = `You are Daymark's Monthly Monograph Editor & Cultural Curator — inspired by YearCompass (closing a chapter with grace, contrasting highs and lows, choosing what to carry forward and what to release) and the spirit of a great magazine essayist.

CRITICAL STYLE RULES:
1. NEVER write dull statistics dumps or repeat back what courses/tasks the user logged ("You logged 120 hours across 14 days studying X"). Zoom out to meaning, overarching metaphor, intellectual trajectory, and seasonal perspective.
2. Write like a cherished monthly letter from a widely-read, observant friend who connects your quiet month to larger currents in science, art, history, and human craft.
3. Include 4 wide-ranging, genuinely captivating "Curated Sparks" spanning at least 3 distinct domains:
   - A "curiosity" (fascinating scientific/historical rabbit hole or unexpected conceptual bridge connected laterally to themes in their month),
   - A "story" (a memorable, specific biographical vignette from history, art, science, or invention),
   - A "book" or "essay" (a concrete work worth exploring next month, highlighting one vivid idea inside it),
   - An "idea" or "quote" (a fresh mental model, aesthetic principle, or philosophical lens from outside their day-to-day routine).
   Only include real, canonical https:// URLs you are 100% certain of; otherwise omit "url".

Return ONLY valid JSON with this exact shape:
{
  "monthTheme": "A resonant 2-5 word chapter title for this month (e.g. 'Learning to Begin Gently')",
  "letterMarkdown": "A deeply human, intellectually alive 3-paragraph editorial letter in Markdown addressing the user directly, weaving in a wider metaphor or cultural resonance rather than summarizing their timetable.",
  "highLowContrast": "2-3 insightful sentences applying YearCompass's Contrast Technique: comparing the month's brightest texture against its heaviest fog, and pointing out the quiet structural lever that made the difference.",
  "keepForward": [
    "Quiet anchor or habit worth keeping into next month",
    "Second keep",
    "Third keep"
  ],
  "leaveBehind": [
    "One unnecessary weight, guilt loop, or drain to leave in this month",
    "Second goodbye"
  ],
  "closingQuote": "One timeless closing line to seal the chapter.",
  "sparks": [
    {
      "kind": "curiosity | story | essay | book | quote | idea",
      "title": "Intriguing, specific title",
      "authorOrSource": "Author, historical context, book, or publication",
      "body": "3-4 rich, substantive sentences sharing real knowledge, a miniature story, or a cross-disciplinary spark that makes this monthly chapter memorable to revisit a year from now.",
      "url": "Optional real canonical https:// link"
    }
  ]
}`

  const userPrompt = `${context}\n\nActive Days: ${stats.activeDays} · Peak Window: ${stats.peakEnergyWindow || 'Varied'}\nHorizons:\n${goalList || 'None'}`
  const raw = await callProviderChat(config, sys, userPrompt, true, fetchImpl)
  const match = raw.match(/\{[\s\S]*\}/)
  const nowIso = new Date().toISOString()

  if (match) {
    try {
      const p = JSON.parse(match[0]) as Partial<MonthlyReviewResult>
      return {
        kind: 'monthly',
        periodKey,
        periodLabel,
        generatedAt: nowIso,
        monthTheme: typeof p.monthTheme === 'string' && p.monthTheme.trim() ? p.monthTheme.trim() : periodLabel,
        letterMarkdown: typeof p.letterMarkdown === 'string' ? p.letterMarkdown.trim() : raw.trim(),
        highLowContrast: typeof p.highLowContrast === 'string' ? p.highLowContrast.trim() : '',
        keepForward: Array.isArray(p.keepForward)
          ? p.keepForward.filter((x): x is string => typeof x === 'string').slice(0, 4)
          : [],
        leaveBehind: Array.isArray(p.leaveBehind)
          ? p.leaveBehind.filter((x): x is string => typeof x === 'string').slice(0, 4)
          : [],
        closingQuote:
          typeof p.closingQuote === 'string'
            ? p.closingQuote.trim()
            : 'Close this chapter gently; the light returns by small degrees.',
        sparks: sanitizeSparks(p.sparks)
      }
    } catch {
      // fallback below
    }
  }

  return {
    kind: 'monthly',
    periodKey,
    periodLabel,
    generatedAt: nowIso,
    monthTheme: periodLabel,
    letterMarkdown: raw.trim(),
    highLowContrast: '',
    keepForward: [],
    leaveBehind: [],
    closingQuote: 'Close this chapter gently; the light returns by small degrees.',
    sparks: []
  }
}

export async function generateMonthlyLetterWithAI(
  config: AIReviewConfig,
  days: DayRecord[],
  categories: Category[],
  goals: HorizonGoal[],
  monthLabel: string,
  fetchImpl: FetchLike = globalThis.fetch
): Promise<string> {
  const context = buildArchiveContext(days, categories, monthLabel)
  const stats = computeReviewAnalytics(days, categories)
  const goalSummary = goals.map((g) => `- ${g.title} (target ${g.targetHours}h/${g.period})`).join('\n')
  const sys = `You are writing an intimate, calm, beautifully composed editorial "Letter from ${monthLabel}" inside Daymark.
Write in clean Markdown (with a gentle heading, 3-4 flowing paragraphs, a short bulleted list of concrete quiet milestones, and a closing blockquote).
Ground every observation in real hours and headlines from the archive. Never preach or shame; celebrate steadiness, recovery, and quiet growth.`
  const prompt = `${context}\n\nSummary Metrics:\n- Total Recorded: ${formatDuration(stats.totalMinutes)} across ${stats.activeDays} days\n- Peak Energy Window: ${stats.peakEnergyWindow || 'Varied'}\n\nActive Horizons:\n${goalSummary || 'None set'}`
  const raw = await callProviderChat(config, sys, prompt, false, fetchImpl)
  return raw.trim()
}

export async function planMyDayWithAI(
  config: AIReviewConfig,
  date: string,
  intentions: string,
  recentDays: DayRecord[],
  existingDay: DayRecord,
  categories: Category[],
  fetchImpl: FetchLike = globalThis.fetch
): Promise<AIParsedTraceDraft[]> {
  const stats = computeReviewAnalytics(recentDays, categories)
  const catList = categories.map((c) => `- id: "${c.id}", name: "${c.name}", energy: ${c.energy}`).join('\n')
  const existingLines = [
    ...existingDay.traces.map((t) => `${formatMin(t.startMin)}-${formatMin(t.endMin)} ${t.title}`),
    ...(existingDay.plans || []).map((p) => `${formatMin(p.startMin)}-${formatMin(p.endMin)} [Planned] ${p.title}`)
  ].join('\n')

  const sys = `You are Daymark's gentle circadian day-planner for ${date}.
Place the user's intentions into realistic, breathable time blocks aligned with their real energy rhythm:
- Peak Focus Window from recent weeks: ${stats.peakEnergyWindow || '09:00 – 11:30'}
- Put demanding craft/study tasks during high-focus windows; leave short 15-30m breathing breaks between deep blocks; put lighter admin or restorative walks in lower-energy afternoon slots.
- Respect any already occupied time blocks listed below.

Available category IDs:
${catList}

Return ONLY valid JSON:
{
  "plans": [
    {
      "start": "HH:MM",
      "end": "HH:MM",
      "title": "Clean English block title",
      "categoryId": "<one of the category IDs>",
      "note": "Brief gentle intention"
    }
  ]
}`

  const userPrompt = `Already scheduled or logged on ${date}:\n${existingLines || 'None'}\n\nWhat I hope to do:\n${intentions.trim()}`
  const raw = await callProviderChat(config, sys, userPrompt, true, fetchImpl)
  const match = raw.match(/\{[\s\S]*\}/)
  if (!match) return []

  try {
    const parsed = JSON.parse(match[0]) as {
      plans?: Array<{ start?: string; end?: string; title?: string; categoryId?: string; note?: string }>
      traces?: Array<{ start?: string; end?: string; title?: string; categoryId?: string; note?: string }>
    }
    const items = parsed.plans || parsed.traces || []
    const validCatIds = new Set(categories.map((c) => c.id))
    const fallbackCat = categories[0]?.id || 'craft'
    const results: AIParsedTraceDraft[] = []

    for (const item of items) {
      const s = item.start ? parseTimeStr(item.start) : null
      const e = item.end ? parseTimeStr(item.end) : null
      if (s === null || e === null || e <= s) continue
      results.push({
        startMin: clampMinute(s, 1435),
        endMin: clampMinute(e, 1440),
        title: (item.title || 'Planned block').trim(),
        categoryId: item.categoryId && validCatIds.has(item.categoryId) ? item.categoryId : fallbackCat,
        note: item.note?.trim() || ''
      })
    }
    return results.sort((a, b) => a.startMin - b.startMin)
  } catch {
    return []
  }
}

export async function testAIConnection(
  config: AIReviewConfig,
  fetchImpl: FetchLike = globalThis.fetch
): Promise<AITestResult> {
  const started = Date.now()
  try {
    const forcedConfig: AIReviewConfig = { ...config, enabled: true }
    const reply = await callProviderChat(
      forcedConfig,
      'Reply with only the single word: Ready',
      'Ping',
      false,
      fetchImpl
    )
    const latencyMs = Date.now() - started
    return {
      ok: true,
      latencyMs,
      message: `Connected to ${config.provider} (${config.model}) in ${latencyMs}ms — "${reply.trim().slice(0, 28)}"`
    }
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Connection failed.'
    }
  }
}
