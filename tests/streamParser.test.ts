import { describe, expect, it } from 'vitest'
import { DEFAULT_CATEGORIES } from '@shared/defaults'
import { applyStreamSwitch, closeOngoingTraces, parseStreamInput } from '@shared/streamParser'

describe('Interstitial Stream Parser', () => {
  it('parses title and #category shorthand', () => {
    const parsed = parseStreamInput('Reading Marcus Aurelius #mind', DEFAULT_CATEGORIES, 600)
    expect(parsed.title).toBe('Reading Marcus Aurelius')
    expect(parsed.categoryId).toBe('mind')
    expect(parsed.startMin).toBe(600)
    expect(parsed.endMin).toBeUndefined()
  })

  it('matches sub-category tokens and @HH:MM backdating', () => {
    const parsed = parseStreamInput('@08:15 River walk #Exercise', DEFAULT_CATEGORIES, 720)
    expect(parsed.title).toBe('River walk')
    expect(parsed.startMin).toBe(495)
    expect(parsed.categoryId).toBe('vitality')
    expect(parsed.subCategoryId).toBe('vitality-move')
    expect(parsed.explicitTime).toBe(true)
  })

  it('parses explicit @HH:MM-HH:MM ranges as completed blocks', () => {
    const parsed = parseStreamInput('@09:00-10:45 Architecture notes #craft', DEFAULT_CATEGORIES, 900)
    expect(parsed.startMin).toBe(540)
    expect(parsed.endMin).toBe(645)
    expect(parsed.title).toBe('Architecture notes')
    expect(parsed.categoryId).toBe('craft')
  })

  it('auto-closes previous ongoing trace when switching tasks', () => {
    const firstParsed = parseStreamInput('@09:00 Deep writing #craft', DEFAULT_CATEGORIES, 540)
    const afterFirst = applyStreamSwitch([], firstParsed, {
      isToday: true,
      source: 'stream',
      nowIso: '2026-12-16T09:00:00.000Z'
    })
    expect(afterFirst).toHaveLength(1)
    expect(afterFirst[0].isOngoing).toBe(true)

    const secondParsed = parseStreamInput('@10:30 Coffee & stretch #vitality', DEFAULT_CATEGORIES, 630)
    const afterSecond = applyStreamSwitch(afterFirst, secondParsed, {
      isToday: true,
      source: 'stream',
      nowIso: '2026-12-16T10:30:00.000Z'
    })

    expect(afterSecond).toHaveLength(2)
    expect(afterSecond[0].isOngoing).toBe(false)
    expect(afterSecond[0].startMin).toBe(540)
    expect(afterSecond[0].endMin).toBe(630)
    expect(afterSecond[1].isOngoing).toBe(true)
    expect(afterSecond[1].startMin).toBe(630)

    const closed = closeOngoingTraces(afterSecond, 660)
    expect(closed[1].isOngoing).toBe(false)
    expect(closed[1].endMin).toBe(660)
  })
})
