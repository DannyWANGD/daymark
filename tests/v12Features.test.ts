import { mkdtemp, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_CATEGORIES, DEFAULT_GOALS } from '@shared/defaults'
import { generateSampleArchive } from '@shared/sampleSeed'
import type { HorizonGoal, TraceEntry } from '@shared/types'
import {
  synthesizeMonthlyReviewWithAI,
  synthesizeWeeklyReviewWithAI
} from '../src/main/aiService'
import { VaultService } from '../src/main/vaultService'
import { traceMatchesHorizon } from '../src/renderer/src/components/HorizonsView'

describe('v1.2 Features — Sub-category Horizons, Weekly/Monthly AI Reviews & Vault Persistence', () => {
  let tempDir: string
  let vault: VaultService

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'daymark-v12-'))
    vault = new VaultService(tempDir)
    await vault.ensureVaultStructure()
  })

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true })
  })

  it('matches Horizons strictly by sub-category and optional keywords', () => {
    const subMap = new Map([
      ['mind-read', 'Reading'],
      ['mind-study', 'Learning'],
      ['craft-build', 'Engineering']
    ])

    const rosGoal: HorizonGoal = {
      id: 'g_ros',
      title: 'ROS2 Robotics Lab',
      targetHours: 8,
      period: 'week',
      categoryIds: ['craft'],
      subCategoryIds: ['craft-build'],
      keywords: ['ROS2'],
      color: '#4F6D8A',
      createdAt: '2026-12-01T00:00:00Z'
    }

    const baseTrace: TraceEntry = {
      id: 't1',
      startMin: 600,
      endMin: 660,
      title: 'ROS2 Navigation HW',
      categoryId: 'craft',
      subCategoryId: 'craft-build',
      attachments: [],
      source: 'timeline',
      createdAt: '',
      updatedAt: ''
    }

    expect(traceMatchesHorizon(baseTrace, rosGoal, subMap)).toBe(true)
    expect(traceMatchesHorizon({ ...baseTrace, title: 'Web UI styling' }, rosGoal, subMap)).toBe(false)
    expect(
      traceMatchesHorizon({ ...baseTrace, subCategoryId: 'mind-study' }, rosGoal, subMap)
    ).toBe(false)
  })

  it('parses Weekly & Monthly AI reviews, sanitizes Spark URLs, and saves them locally in reviews/', async () => {
    const sample = generateSampleArchive('2026-12-16')
    const mockWeeklyFetch = async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  themeTitle: 'Steadiness Through Winter Light',
                  narrative: 'Your mornings carried a quiet rhythm this week.',
                  energyChargers: ['Morning walk before checking feeds'],
                  gentleRelease: ['Trying to perfect everything in one sitting'],
                  nextWeekExperiment: 'Take a 15-minute screen-free walk at 14:30.',
                  closingQuote: 'Small returns build a life.',
                  sparks: [
                    {
                      kind: 'essay',
                      title: 'How to Do Great Work',
                      authorOrSource: 'Paul Graham',
                      body: 'A grounded reminder that curiosity grows best without self-criticism.',
                      url: 'https://paulgraham.com/greatwork.html'
                    },
                    {
                      kind: 'story',
                      title: 'Lyubishchev’s Quiet Ledger',
                      authorOrSource: 'Historical Note',
                      body: 'He kept an honest time log for 56 years without ever punishing himself.',
                      url: 'not-a-valid-url'
                    }
                  ]
                })
              }
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )

    const weekly = await synthesizeWeeklyReviewWithAI(
      {
        enabled: true,
        provider: 'deepseek',
        endpoint: 'https://api.deepseek.com/v1',
        model: 'deepseek-chat',
        apiKey: 'sk-mock'
      },
      sample.slice(-7),
      DEFAULT_CATEGORIES,
      DEFAULT_GOALS,
      '2026-12-14_2026-12-20',
      'Dec 14 – Dec 20',
      mockWeeklyFetch
    )

    expect(weekly.themeTitle).toBe('Steadiness Through Winter Light')
    expect(weekly.sparks).toHaveLength(2)
    expect(weekly.sparks[0].url).toBe('https://paulgraham.com/greatwork.html')
    expect(weekly.sparks[1].url).toBeUndefined()

    await vault.saveWeeklyReview(weekly)
    const loadedWeekly = await vault.loadWeeklyReview('2026-12-14_2026-12-20')
    expect(loadedWeekly?.themeTitle).toBe('Steadiness Through Winter Light')

    const mockMonthlyFetch = async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  monthTheme: 'Learning to Begin Gently',
                  letterMarkdown: 'December asked less for speed and more for quiet honesty.',
                  highLowContrast: 'Days with morning daylight consistently outperformed late starts.',
                  keepForward: ['Morning walks', 'Short evening reading'],
                  leaveBehind: ['Guilt over slow afternoons'],
                  closingQuote: 'Close this chapter with kindness.',
                  sparks: [
                    {
                      kind: 'book',
                      title: 'Four Thousand Weeks',
                      authorOrSource: 'Oliver Burkeman',
                      body: 'Frees you from the trap of trying to clear an infinite inbox.'
                    }
                  ]
                })
              }
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )

    const monthly = await synthesizeMonthlyReviewWithAI(
      {
        enabled: true,
        provider: 'deepseek',
        endpoint: 'https://api.deepseek.com/v1',
        model: 'deepseek-chat',
        apiKey: 'sk-mock'
      },
      sample,
      DEFAULT_CATEGORIES,
      DEFAULT_GOALS,
      '2026-12',
      'December 2026',
      mockMonthlyFetch
    )

    expect(monthly.monthTheme).toBe('Learning to Begin Gently')
    expect(monthly.keepForward).toHaveLength(2)
    await vault.saveMonthlyReview(monthly)
    const loadedMonthly = await vault.loadMonthlyReview('2026-12')
    expect(loadedMonthly?.monthTheme).toBe('Learning to Begin Gently')

    await vault.seedSampleArchive('2026-12-16')
    const journals = await vault.listJournalDays()
    expect(journals.length).toBe(14)
  })
})
