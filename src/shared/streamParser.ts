import type { Category, TraceEntry } from './types'
import { clampMinute, createId, parseTimeStr } from './time'

export interface ParsedStreamInput {
  title: string
  startMin: number
  endMin?: number
  categoryId: string
  subCategoryId: string | null
  explicitTime: boolean
}

function matchCategoryToken(
  token: string,
  categories: Category[]
): { categoryId: string; subCategoryId: string | null } | null {
  const lower = token.toLowerCase()
  for (const cat of categories) {
    if (
      cat.id.toLowerCase() === lower ||
      cat.name.toLowerCase() === lower ||
      cat.name.toLowerCase().replace(/[^a-z0-9]/g, '') === lower
    ) {
      return { categoryId: cat.id, subCategoryId: null }
    }
    for (const sub of cat.subCategories) {
      if (
        sub.id.toLowerCase() === lower ||
        sub.name.toLowerCase() === lower ||
        sub.name.toLowerCase().replace(/[^a-z0-9]/g, '') === lower
      ) {
        return { categoryId: cat.id, subCategoryId: sub.id }
      }
    }
  }
  // Prefix fallback
  for (const cat of categories) {
    if (cat.id.toLowerCase().startsWith(lower) || cat.name.toLowerCase().startsWith(lower)) {
      return { categoryId: cat.id, subCategoryId: null }
    }
    for (const sub of cat.subCategories) {
      if (sub.name.toLowerCase().startsWith(lower)) {
        return { categoryId: cat.id, subCategoryId: sub.id }
      }
    }
  }
  return null
}

/**
 * Parses a FluxTime-inspired single-line interstitial entry:
 * Examples:
 * - "Drafting architecture spec #craft"
 * - "@09:15 Morning walk along the river #vitality"
 * - "@14:00-15:30 Reading Marcus Aurelius #mind"
 */
export function parseStreamInput(
  raw: string,
  categories: Category[],
  nowMin: number,
  fallbackCategoryId?: string
): ParsedStreamInput {
  let working = raw.trim()
  let startMin = clampMinute(nowMin, 1435)
  let endMin: number | undefined
  let explicitTime = false

  // Support @HH:MM-HH:MM range first
  const rangeMatch = working.match(/@(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/)
  if (rangeMatch) {
    const s = parseTimeStr(rangeMatch[1])
    const e = parseTimeStr(rangeMatch[2])
    if (s !== null && e !== null && e > s) {
      startMin = s
      endMin = e
      explicitTime = true
    }
    working = working.replace(rangeMatch[0], ' ')
  } else {
    // Support single @HH:MM timestamp
    const timeMatch = working.match(/@(\d{1,2}:\d{2})/)
    if (timeMatch) {
      const parsed = parseTimeStr(timeMatch[1])
      if (parsed !== null) {
        startMin = clampMinute(parsed, 1435)
        explicitTime = true
      }
      working = working.replace(timeMatch[0], ' ')
    }
  }

  // Extract #category tag
  let categoryId = fallbackCategoryId || categories[0]?.id || 'craft'
  let subCategoryId: string | null = null
  const tagMatches = [...working.matchAll(/#([a-zA-Z0-9_-]+)/g)]
  for (const m of tagMatches) {
    const matched = matchCategoryToken(m[1], categories)
    if (matched) {
      categoryId = matched.categoryId
      subCategoryId = matched.subCategoryId
      working = working.replace(m[0], ' ')
      break
    }
  }

  const title = working.replace(/\s+/g, ' ').trim() || 'Untitled trace'

  return {
    title,
    startMin,
    endMin,
    categoryId,
    subCategoryId,
    explicitTime
  }
}

/**
 * Applies an interstitial journal switch:
 * - If an explicit start-end range is provided, inserts a completed block cleanly.
 * - Otherwise closes any currently ongoing trace at the new switch time, and starts a new ongoing trace (if today) or 30m trace (if past).
 */
export function applyStreamSwitch(
  existingTraces: TraceEntry[],
  parsed: ParsedStreamInput,
  options: {
    isToday: boolean
    source: 'stream' | 'quick-trace'
    nowIso?: string
  }
): TraceEntry[] {
  const nowIso = options.nowIso ?? new Date().toISOString()
  const updated = existingTraces.map((t) => ({ ...t }))

  if (parsed.endMin !== undefined) {
    const entry: TraceEntry = {
      id: createId('tr'),
      startMin: parsed.startMin,
      endMin: parsed.endMin,
      isOngoing: false,
      title: parsed.title,
      categoryId: parsed.categoryId,
      subCategoryId: parsed.subCategoryId,
      note: '',
      energyOverride: null,
      attachments: [],
      source: options.source,
      createdAt: nowIso,
      updatedAt: nowIso
    }
    return [...updated, entry].sort((a, b) => a.startMin - b.startMin)
  }

  // Close any active ongoing trace cleanly at the switch moment
  for (const t of updated) {
    if (t.isOngoing) {
      t.isOngoing = false
      t.endMin = clampMinute(Math.max(t.startMin + 5, parsed.startMin), 1440)
      t.updatedAt = nowIso
    }
  }

  const newEntry: TraceEntry = {
    id: createId('tr'),
    startMin: parsed.startMin,
    endMin: clampMinute(parsed.startMin + 30, 1440),
    isOngoing: options.isToday,
    title: parsed.title,
    categoryId: parsed.categoryId,
    subCategoryId: parsed.subCategoryId,
    note: '',
    energyOverride: null,
    attachments: [],
    source: options.source,
    createdAt: nowIso,
    updatedAt: nowIso
  }

  return [...updated, newEntry].sort((a, b) => a.startMin - b.startMin)
}

export function closeOngoingTraces(
  existingTraces: TraceEntry[],
  endMin: number,
  nowIso: string = new Date().toISOString()
): TraceEntry[] {
  return existingTraces.map((t) => {
    if (!t.isOngoing) return t
    return {
      ...t,
      isOngoing: false,
      endMin: clampMinute(Math.max(t.startMin + 5, endMin), 1440),
      updatedAt: nowIso
    }
  })
}
