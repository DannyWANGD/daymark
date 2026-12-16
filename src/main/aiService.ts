import { computeReviewAnalytics } from '@shared/analytics'
import { clampMinute, formatDuration, formatMin, parseTimeStr } from '@shared/time'
import type {
  AIParsedTraceDraft,
  AIReviewConfig,
  AIReviewResult,
  AITestResult,
  Category,
  DayRecord,
  HorizonGoal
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

const ASK_SYSTEM_PROMPT = `You are a calm, perceptive companion inside Daymark, a local-first hourly life archive.
Answer the user's question based strictly on their recorded traces, headlines, reflections, and circadian patterns.
Respond warmly, clearly, and concisely in plain prose or short bullet points. Never scold or lecture; always ground observations in real hours from the archive. Match the language of the user's question (English or Chinese).`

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
