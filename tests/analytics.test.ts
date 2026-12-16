import { describe, expect, it } from 'vitest'
import { computeReviewAnalytics } from '@shared/analytics'
import { DEFAULT_CATEGORIES } from '@shared/defaults'
import type { DayRecord } from '@shared/types'

describe('Review Analytics & Circadian Energy Curve', () => {
  const sampleDays: DayRecord[] = [
    {
      schemaVersion: 1,
      date: '2026-12-15',
      headline: 'Steady morning craft',
      reflection: '',
      updatedAt: '2026-12-15T22:00:00.000Z',
      traces: [
        {
          id: 't1',
          startMin: 540, // 09:00
          endMin: 690, // 11:30 (150m high focus)
          title: 'Deep design session',
          categoryId: 'craft',
          attachments: [],
          source: 'timeline',
          createdAt: '2026-12-15T09:00:00.000Z',
          updatedAt: '2026-12-15T11:30:00.000Z'
        },
        {
          id: 't2',
          startMin: 840, // 14:00
          endMin: 900, // 15:00 (60m low energy admin)
          title: 'Paperwork & emails',
          categoryId: 'life',
          attachments: [],
          source: 'timeline',
          createdAt: '2026-12-15T14:00:00.000Z',
          updatedAt: '2026-12-15T15:00:00.000Z'
        },
        {
          id: 't3',
          startMin: 1080, // 18:00
          endMin: 1140, // 19:00 (60m restorative)
          title: 'Evening walk',
          categoryId: 'vitality',
          attachments: [],
          source: 'stream',
          createdAt: '2026-12-15T18:00:00.000Z',
          updatedAt: '2026-12-15T19:00:00.000Z'
        }
      ]
    }
  ]

  it('computes totals, longest focus, breakdown, and peak energy window accurately', () => {
    const stats = computeReviewAnalytics(sampleDays, DEFAULT_CATEGORIES, '2026-12-16')
    expect(stats.totalMinutes).toBe(270)
    expect(stats.activeDays).toBe(1)
    expect(stats.longestFocusMinutes).toBe(150)
    expect(stats.categoryBreakdown[0].category.id).toBe('craft')
    expect(stats.categoryBreakdown[0].minutes).toBe(150)
    expect(stats.energyCurve).toHaveLength(48)

    // Morning 09:30 bucket (index 19) should be strongly positive; 14:00 bucket (index 28) negative
    expect(stats.energyCurve[19].score).toBeGreaterThan(0.7)
    expect(stats.energyCurve[28].score).toBeLessThan(-0.3)
    expect(stats.peakEnergyWindow).toBe('09:00 – 11:00')
  })

  it('respects per-trace energyOverride over pillar default', () => {
    const overridden: DayRecord[] = [
      {
        ...sampleDays[0],
        traces: [
          {
            ...sampleDays[0].traces[1], // 14:00 life/admin (default low)
            energyOverride: 'high'
          }
        ]
      }
    ]
    const stats = computeReviewAnalytics(overridden, DEFAULT_CATEGORIES, '2026-12-16')
    expect(stats.energyCurve[28].score).toBeGreaterThan(0.5)
    expect(stats.longestFocusMinutes).toBe(60)
  })
})
