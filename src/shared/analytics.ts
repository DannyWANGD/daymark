import type { Category, DayRecord, EnergyLevel } from './types'
import { formatMin, getEffectiveEndMin, toDateKey } from './time'

export const ENERGY_WEIGHTS: Record<EnergyLevel, number> = {
  high: 1.0,
  restorative: 0.55,
  neutral: 0.05,
  low: -0.7
}

export interface CategoryBreakdown {
  category: Category
  minutes: number
  percentage: number
  traceCount: number
}

export interface DailyRhythmPoint {
  date: string
  totalMinutes: number
  byCategory: Record<string, number>
}

export interface EnergyCurvePoint {
  bucketIndex: number // 0..47 (30-min buckets)
  minuteOfDay: number // 0, 30, 60...
  label: string
  score: number // smoothed -1..1
  rawScore: number
  sampleCount: number
}

export interface MomentumTrendPoint {
  date: string
  focusMinutes: number
  restorativeMinutes: number
  totalMinutes: number
  movingAvgTotal: number
  movingAvgFocus: number
}

export interface ReviewAnalytics {
  totalMinutes: number
  activeDays: number
  totalDays: number
  averageMinutesPerActiveDay: number
  coveragePercent: number
  longestFocusMinutes: number
  peakEnergyWindow: string | null
  categoryBreakdown: CategoryBreakdown[]
  dailyRhythm: DailyRhythmPoint[]
  energyCurve: EnergyCurvePoint[]
  momentumTrend: MomentumTrendPoint[]
}

export function computeReviewAnalytics(
  days: DayRecord[],
  categories: Category[],
  todayKey: string = toDateKey(),
  nowMin?: number
): ReviewAnalytics {
  const catMap = new Map(categories.map((c) => [c.id, c]))
  const minutesByCat = new Map<string, number>()
  const countByCat = new Map<string, number>()

  let totalMinutes = 0
  let activeDays = 0
  let longestFocusMinutes = 0

  // 48 half-hour buckets across the 24-hour clock
  const bucketSums = new Array<number>(48).fill(0)
  const bucketCounts = new Array<number>(48).fill(0)

  const dailyRhythm: DailyRhythmPoint[] = []
  const rawMomentum: { date: string; focusMinutes: number; restorativeMinutes: number; totalMinutes: number }[] = []

  for (const day of days) {
    const isToday = day.date === todayKey
    let dayTotal = 0
    let dayFocus = 0
    let dayRestorative = 0
    const dayByCat: Record<string, number> = {}

    for (const trace of day.traces) {
      const end = getEffectiveEndMin(trace, isToday, nowMin)
      const dur = Math.max(0, end - trace.startMin)
      if (dur <= 0) continue

      dayTotal += dur
      totalMinutes += dur
      dayByCat[trace.categoryId] = (dayByCat[trace.categoryId] || 0) + dur
      minutesByCat.set(trace.categoryId, (minutesByCat.get(trace.categoryId) || 0) + dur)
      countByCat.set(trace.categoryId, (countByCat.get(trace.categoryId) || 0) + 1)

      const cat = catMap.get(trace.categoryId)
      const energy: EnergyLevel = trace.energyOverride || cat?.energy || 'neutral'
      if (energy === 'high') {
        dayFocus += dur
        if (dur > longestFocusMinutes) {
          longestFocusMinutes = dur
        }
      } else if (energy === 'restorative') {
        dayRestorative += dur
      }

      // Accumulate energy across covered 30-min buckets
      const weight = ENERGY_WEIGHTS[energy]
      const startBucket = Math.max(0, Math.floor(trace.startMin / 30))
      const endBucket = Math.min(47, Math.floor((end - 1) / 30))
      for (let b = startBucket; b <= endBucket; b++) {
        const bStart = b * 30
        const bEnd = bStart + 30
        const overlap = Math.max(0, Math.min(end, bEnd) - Math.max(trace.startMin, bStart))
        if (overlap > 0) {
          const frac = overlap / 30
          bucketSums[b] += weight * frac
          bucketCounts[b] += frac
        }
      }
    }

    if (dayTotal > 0) activeDays++
    dailyRhythm.push({
      date: day.date,
      totalMinutes: dayTotal,
      byCategory: dayByCat
    })
    rawMomentum.push({
      date: day.date,
      focusMinutes: dayFocus,
      restorativeMinutes: dayRestorative,
      totalMinutes: dayTotal
    })
  }

  // 7-day trailing moving average for smooth momentum trendline
  const momentumTrend: MomentumTrendPoint[] = rawMomentum.map((pt, idx) => {
    const start = Math.max(0, idx - 6)
    const slice = rawMomentum.slice(start, idx + 1)
    const avgTotal = slice.reduce((a, x) => a + x.totalMinutes, 0) / slice.length
    const avgFocus = slice.reduce((a, x) => a + x.focusMinutes, 0) / slice.length
    return {
      ...pt,
      movingAvgTotal: Math.round(avgTotal),
      movingAvgFocus: Math.round(avgFocus)
    }
  })

  // Raw energy scores per 30-min bucket
  const rawScores = bucketSums.map((sum, i) => (bucketCounts[i] > 0.05 ? sum / bucketCounts[i] : 0))

  // Gentle Gaussian 3-point smoothing for a refined circadian wave
  const energyCurve: EnergyCurvePoint[] = rawScores.map((raw, i) => {
    const prev = i > 0 ? rawScores[i - 1] : raw
    const next = i < 47 ? rawScores[i + 1] : raw
    const hasSamples =
      bucketCounts[i] > 0.05 ||
      (i > 0 && bucketCounts[i - 1] > 0.05) ||
      (i < 47 && bucketCounts[i + 1] > 0.05)
    const smoothed = hasSamples ? prev * 0.25 + raw * 0.5 + next * 0.25 : 0
    return {
      bucketIndex: i,
      minuteOfDay: i * 30,
      label: formatMin(i * 30),
      score: Number(smoothed.toFixed(3)),
      rawScore: Number(raw.toFixed(3)),
      sampleCount: Number(bucketCounts[i].toFixed(2))
    }
  })

  // Detect best 2-hour Peak Energy Window (4 consecutive 30-min buckets with logged data)
  let bestWindowScore = -Infinity
  let bestStartBucket = -1
  for (let i = 0; i <= 44; i++) {
    let sum = 0
    let samples = 0
    for (let k = 0; k < 4; k++) {
      sum += energyCurve[i + k].score
      samples += energyCurve[i + k].sampleCount
    }
    if (samples >= 0.5 && sum > bestWindowScore) {
      bestWindowScore = sum
      bestStartBucket = i
    }
  }

  const peakEnergyWindow =
    bestStartBucket >= 0 && bestWindowScore > 0.2
      ? `${formatMin(bestStartBucket * 30)} – ${formatMin((bestStartBucket + 4) * 30)}`
      : null

  const categoryBreakdown: CategoryBreakdown[] = categories
    .map((cat) => {
      const minutes = minutesByCat.get(cat.id) || 0
      return {
        category: cat,
        minutes,
        percentage: totalMinutes > 0 ? (minutes / totalMinutes) * 100 : 0,
        traceCount: countByCat.get(cat.id) || 0
      }
    })
    .filter((b) => b.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes)

  const totalDays = Math.max(1, days.length)
  const averageMinutesPerActiveDay = activeDays > 0 ? Math.round(totalMinutes / activeDays) : 0
  const coveragePercent = Math.min(100, Math.round((totalMinutes / (totalDays * 1440)) * 100))

  return {
    totalMinutes,
    activeDays,
    totalDays: days.length,
    averageMinutesPerActiveDay,
    coveragePercent,
    longestFocusMinutes,
    peakEnergyWindow,
    categoryBreakdown,
    dailyRhythm,
    energyCurve,
    momentumTrend
  }
}
