import { mkdtemp, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_CATEGORIES } from '@shared/defaults'
import { generateSampleArchive } from '@shared/sampleSeed'
import { applyStreamSwitch, closeOngoingTraces, parseStreamInput } from '@shared/streamParser'
import type { MonthlyReviewResult, WeeklyReviewResult } from '@shared/types'
import { synthesizeDailyReviewWithAI } from '../src/main/aiService'
import { VaultService } from '../src/main/vaultService'

describe('v1.3 Features — Separated Daily/Weekly/Monthly Reviews & Daytime Work-Alongside Stream', () => {
  let tempDir: string
  let vault: VaultService

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'daymark-v13-'))
    vault = new VaultService(tempDir)
    await vault.ensureVaultStructure()
  })

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true })
  })

  it('synthesizes an Evening Daily Review and persists it independently from personal journal & weekly/monthly archives', async () => {
    const sample = generateSampleArchive('2026-12-16')
    const day = sample[sample.length - 1]
    await vault.saveDay(day)

    const mockFetch = async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  headlineSuggestion: 'Quiet Focus Through Winter Rain',
                  reflection:
                    'You eased into the morning without rushing and protected a deep engineering block before noon.',
                  microWins: [
                    'Walked outside before opening any feeds',
                    'Closed the afternoon without guilt'
                  ],
                  sparks: [
                    {
                      kind: 'curiosity',
                      title: 'Faraday’s Bookbinder Notebooks',
                      authorOrSource: 'Royal Institution Archive',
                      body: 'Before inventing the first electric motor, Michael Faraday taught himself electromagnetism by reading the encyclopedias he bound by hand.',
                      url: 'https://en.wikipedia.org/wiki/Michael_Faraday'
                    },
                    {
                      kind: 'story',
                      title: 'Charles Darwin’s Sandwalk',
                      authorOrSource: 'Down House, Kent',
                      body: 'Darwin solved his hardest problems not at his desk, but during slow gravel-path walks between short work blocks.',
                      url: 'https://www.english-heritage.org.uk/visit/places/home-of-charles-darwin-down-house/'
                    }
                  ],
                  closingNote: 'Rest tonight — tomorrow only asks for one honest start.'
                })
              }
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )

    const daily = await synthesizeDailyReviewWithAI(
      {
        enabled: true,
        provider: 'deepseek',
        endpoint: 'https://api.deepseek.com/v1',
        model: 'deepseek-chat',
        apiKey: 'sk-test'
      },
      day,
      DEFAULT_CATEGORIES,
      mockFetch
    )

    expect(daily.kind).toBe('daily')
    expect(daily.date).toBe(day.date)
    expect(daily.headlineSuggestion).toBe('Quiet Focus Through Winter Rain')
    expect(daily.microWins).toHaveLength(2)
    expect(daily.sparks).toHaveLength(2)
    expect(daily.sparks?.[0].kind).toBe('curiosity')
    expect(daily.spark?.title).toBe('Faraday’s Bookbinder Notebooks')
    expect(daily.spark?.url).toContain('https://')

    await vault.saveDailyReview(daily)
    const loaded = await vault.loadDailyReview(day.date)
    expect(loaded?.headlineSuggestion).toBe('Quiet Focus Through Winter Rain')

    // Confirm personal journal in days/YYYY/MM/YYYY-MM-DD.json was never altered by saving the daily AI review
    const reloadedDay = await vault.loadDay(day.date)
    expect(reloadedDay.reflection).toBe(day.reflection)
  })

  it('lists saved Weekly and Monthly reviews independently in reverse chronological order', async () => {
    const w1: WeeklyReviewResult = {
      kind: 'weekly',
      periodKey: '2026-12-07_2026-12-13',
      periodLabel: 'Dec 7 – Dec 13',
      generatedAt: '2026-12-13T21:00:00Z',
      themeTitle: 'First Quiet Week',
      narrative: 'A calm beginning.',
      energyChargers: ['Morning light'],
      gentleRelease: ['Rushing'],
      nextWeekExperiment: 'Walk 15m after lunch.',
      closingQuote: 'Begin gently.',
      sparks: []
    }
    const w2: WeeklyReviewResult = {
      ...w1,
      periodKey: '2026-12-14_2026-12-20',
      periodLabel: 'Dec 14 – Dec 20',
      themeTitle: 'Second Steady Week'
    }
    await vault.saveWeeklyReview(w1)
    await vault.saveWeeklyReview(w2)

    const m1: MonthlyReviewResult = {
      kind: 'monthly',
      periodKey: '2026-11',
      periodLabel: 'November 2026',
      generatedAt: '2026-11-30T21:00:00Z',
      monthTheme: 'Autumn Reset',
      letterMarkdown: 'November slowed the noise.',
      highLowContrast: 'Walks helped.',
      keepForward: ['Early sleep'],
      leaveBehind: ['Late scrolling'],
      closingQuote: 'Keep what nourishes.',
      sparks: []
    }
    const m2: MonthlyReviewResult = {
      ...m1,
      periodKey: '2026-12',
      periodLabel: 'December 2026',
      monthTheme: 'Winter Clarity'
    }
    await vault.saveMonthlyReview(m1)
    await vault.saveMonthlyReview(m2)

    const weeks = await vault.listSavedWeeklyReviews()
    const months = await vault.listSavedMonthlyReviews()

    expect(weeks.map((w) => w.periodKey)).toEqual([
      '2026-12-14_2026-12-20',
      '2026-12-07_2026-12-13'
    ])
    expect(months.map((m) => m.periodKey)).toEqual(['2026-12', '2026-11'])
  })

  it('supports daytime work-alongside sub-category tagging and -15m forgot-to-stop recovery', () => {
    const parsed = parseStreamInput('ROS2 Navigation Lab', DEFAULT_CATEGORIES, 600, 'craft')
    parsed.subCategoryId = 'craft-build'

    const traces = applyStreamSwitch([], parsed, {
      isToday: true,
      source: 'stream',
      nowIso: '2026-12-16T10:00:00Z'
    })

    expect(traces).toHaveLength(1)
    expect(traces[0].isOngoing).toBe(true)
    expect(traces[0].categoryId).toBe('craft')
    expect(traces[0].subCategoryId).toBe('craft-build')

    // User stepped away at 10:45 and realized at 11:00 -> clicked -15m Finish
    const closed = closeOngoingTraces(traces, 660 - 15)
    expect(closed[0].isOngoing).toBe(false)
    expect(closed[0].startMin).toBe(600)
    expect(closed[0].endMin).toBe(645)
  })
})
