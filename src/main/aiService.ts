import { formatDuration, formatMin } from '@shared/time'
import type { AIReviewConfig, AIReviewResult, Category, DayRecord } from '@shared/types'

const SYSTEM_PROMPT = `You are a calm, perceptive journal companion inside Daymark, a personal hourly life archive.
Your voice is mature, grounded, warmly optimistic, and understated—never preachy, never corporate, and never guilt-inducing.
Analyze the user's recorded days and return valid JSON with this exact shape:
{
  "summary": "2-3 warm, clear sentences reflecting on the rhythm and texture of this period.",
  "patterns": ["Concise factual observation 1", "Concise factual observation 2", "Concise factual observation 3"],
  "encouragement": "One quiet, sincere sentence noticing genuine steadiness or suggesting a gentle next step."
}`

function buildUserPrompt(days: DayRecord[], categories: Category[], rangeLabel: string): string {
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
      lines.push(`  Reflection: ${day.reflection.slice(0, 200)}`)
    }
  }

  return lines.join('\n')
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
      // Fallback to raw prose below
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
  rangeLabel: string
): Promise<AIReviewResult> {
  if (!config.enabled || config.provider === 'none') {
    throw new Error('AI reflection is currently disabled. Enable it in Settings to synthesize reflections.')
  }

  const userPrompt = buildUserPrompt(days, categories, rangeLabel)

  if (config.provider === 'ollama') {
    const base = (config.endpoint || 'http://localhost:11434').replace(/\/+$/, '')
    const res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model || 'llama3.2',
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt }
        ]
      })
    })
    if (!res.ok) {
      throw new Error(`Ollama request failed (${res.status}): ${await res.text()}`)
    }
    const data = (await res.json()) as { message?: { content?: string } }
    return parseAIResponse(data.message?.content || '')
  }

  if (config.provider === 'openai') {
    if (!config.apiKey.trim()) {
      throw new Error('Please configure your OpenAI-compatible API key in Settings.')
    }
    const base = (config.endpoint || 'https://api.openai.com/v1').replace(/\/+$/, '')
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: config.model || 'gpt-4o-mini',
        temperature: 0.6,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt }
        ]
      })
    })
    if (!res.ok) {
      throw new Error(`OpenAI-compatible request failed (${res.status}): ${await res.text()}`)
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    return parseAIResponse(data.choices?.[0]?.message?.content || '')
  }

  if (config.provider === 'gemini') {
    if (!config.apiKey.trim()) {
      throw new Error('Please configure your Gemini API key in Settings.')
    }
    const model = config.model || 'gemini-2.5-flash'
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.6 }
      })
    })
    if (!res.ok) {
      throw new Error(`Gemini request failed (${res.status}): ${await res.text()}`)
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    }
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || ''
    return parseAIResponse(text)
  }

  throw new Error(`Unsupported AI provider: ${config.provider}`)
}
