import type { DayRecord, TraceEntry } from './types'
import { addDays, createId, getNowMinutes, toDateKey } from './time'

interface BlueprintTrace {
  startMin: number
  endMin: number
  title: string
  categoryId: string
  subCategoryId?: string
  note?: string
}

const HEADLINES = [
  'A slow morning that found its footing before noon',
  'Quiet persistence—one clean block at a time',
  'Walked in winter light; clarity returned',
  'Less noise, deeper pages, steadier pace',
  'Small promises kept from sunrise to dusk',
  'Refining the craft without hurrying',
  'An unhurried Sunday of reading and rest',
  'Picked up momentum after a clear morning hour',
  'Stepping away from the screen brought the answer',
  'Warm tea, crisp notes, steady rhythm',
  'Rebuilt the desk and cleared mental fog',
  'Good conversation reminded me what matters',
  'Showing up gently still counts as forward motion',
  'Marking each hour with quiet attention'
]

const REFLECTIONS = [
  'Notice how a 20-minute walk before noon consistently resets my focus for the entire afternoon.',
  'Didn’t finish everything on the list, yet looking at the timeline shows real, honest effort.',
  'Morning energy peaked between 09:00 and 11:30. Protecting that window makes the whole day feel lighter.',
  'Even a quiet day holds texture when you pause to name what happened.'
]

function makeTrace(dateKey: string, bp: BlueprintTrace): TraceEntry {
  const iso = `${dateKey}T00:00:00.000Z`
  return {
    id: createId('tr'),
    startMin: bp.startMin,
    endMin: bp.endMin,
    isOngoing: false,
    title: bp.title,
    categoryId: bp.categoryId,
    subCategoryId: bp.subCategoryId || null,
    note: bp.note || '',
    energyOverride: null,
    attachments: [],
    source: 'timeline',
    createdAt: iso,
    updatedAt: iso
  }
}

/**
 * Generates 14 uplifting, realistic sample days ending today so first-time users
 * can immediately experience the 24h timeline, Year Mosaic, and Circadian Energy Curve.
 */
export function generateSampleArchive(todayKey: string = toDateKey()): DayRecord[] {
  const days: DayRecord[] = []
  const nowMin = getNowMinutes()

  for (let offset = -13; offset <= 0; offset++) {
    const dateKey = addDays(todayKey, offset)
    const idx = offset + 13
    const isToday = offset === 0
    const jitter = (idx % 3) * 15 - 15 // -15, 0, +15 subtle natural variation
    const isWeekend = [0, 6].includes(new Date(`${dateKey}T12:00:00`).getDay())

    const blueprints: BlueprintTrace[] = [
      {
        startMin: 0,
        endMin: isWeekend ? 495 : 450 + jitter,
        title: 'Sleep',
        categoryId: 'vitality',
        subCategoryId: 'vitality-sleep'
      },
      {
        startMin: isWeekend ? 510 : 465 + jitter,
        endMin: isWeekend ? 555 : 510 + jitter,
        title: isWeekend ? 'Slow coffee & morning light' : 'Morning walk & coffee',
        categoryId: 'vitality',
        subCategoryId: 'vitality-move',
        note: 'Stepped outside before opening any feeds.'
      },
      {
        startMin: isWeekend ? 570 : 540,
        endMin: isWeekend ? 660 : 690 + (idx % 2) * 30,
        title: isWeekend
          ? 'Reading essays & taking notes'
          : idx % 2 === 0
            ? 'Lab experiments & benchmark'
            : 'Paper reading & research notes',
        categoryId: isWeekend ? 'mind' : 'craft',
        subCategoryId: isWeekend ? 'mind-read' : idx % 2 === 0 ? 'craft-exp' : 'craft-papers',
        note: isWeekend
          ? 'Annotated two long-form essays with warm tea.\nNoticed a clean analogy to our control loop.'
          : 'Kept feeds closed and worked on one clear thread.\nReproduced baseline curve; next step is ablating step size.'
      },
      {
        startMin: 720,
        endMin: 780,
        title: 'Lunch & unhurried break',
        categoryId: 'vitality',
        subCategoryId: 'vitality-meals'
      },
      {
        startMin: 785,
        endMin: 825,
        title: 'Midday nap & reset',
        categoryId: 'vitality',
        subCategoryId: 'vitality-nap'
      },
      {
        startMin: 840,
        endMin: 945,
        title: isWeekend ? 'Citywalk & wandering old lanes' : 'Coursework & core theory',
        categoryId: isWeekend ? 'connection' : 'mind',
        subCategoryId: isWeekend ? 'connection-citywalk' : 'mind-course',
        note: isWeekend
          ? 'Found a quiet bookshop near the river.\nGood light along the canal.'
          : 'Finished Chapter 2 derivations and worked through three exercises.'
      },
      {
        startMin: 960,
        endMin: 1050,
        title: isWeekend ? 'Coffee with a friend' : 'Afternoon engineering & iteration',
        categoryId: isWeekend ? 'connection' : 'craft',
        subCategoryId: isWeekend ? 'connection-friends' : 'craft-build'
      },
      {
        startMin: 1065,
        endMin: 1125,
        title: idx % 2 === 0 ? 'Evening strength & stretch' : 'Sunset walk',
        categoryId: 'vitality',
        subCategoryId: 'vitality-move'
      },
      {
        startMin: 1140,
        endMin: 1215,
        title: 'Dinner & conversation',
        categoryId: 'connection',
        subCategoryId: 'connection-friends'
      },
      {
        startMin: 1245,
        endMin: 1335,
        title: idx % 3 === 0 ? 'Film & music' : 'Quiet reading before sleep',
        categoryId: idx % 3 === 0 ? 'leisure' : 'mind',
        subCategoryId: idx % 3 === 0 ? 'leisure-art' : 'mind-read'
      },
      {
        startMin: 1380,
        endMin: 1440,
        title: 'Wind down & sleep',
        categoryId: 'vitality',
        subCategoryId: 'vitality-sleep'
      }
    ]

    const traces = blueprints
      .filter((bp) => !isToday || bp.startMin < Math.max(nowMin, 540))
      .map((bp) => {
        if (isToday && bp.endMin > nowMin && bp.startMin < nowMin) {
          const t = makeTrace(dateKey, { ...bp, endMin: Math.max(bp.startMin + 15, nowMin) })
          t.isOngoing = true
          return t
        }
        return makeTrace(dateKey, bp)
      })

    const samplePlans = isToday
      ? [
          {
            id: createId('pl'),
            startMin: 540,
            endMin: 710,
            title: 'Paper reading & research notes',
            categoryId: 'craft',
            subCategoryId: 'craft-papers',
            note: 'Summarize key ablation findings before noon.',
            completed: true
          },
          {
            id: createId('pl'),
            startMin: 840,
            endMin: 960,
            title: 'Coursework & core theory',
            categoryId: 'mind',
            subCategoryId: 'mind-course',
            note: 'Finish Chapter 2 derivations and work through three exercises.',
            completed: false
          },
          {
            id: createId('pl'),
            startMin: 990,
            endMin: 1095,
            title: 'Lab experiments & benchmark',
            categoryId: 'craft',
            subCategoryId: 'craft-exp',
            note: 'Run clean baseline comparison and save plots.',
            completed: false
          },
          {
            id: createId('pl'),
            startMin: 1110,
            endMin: 1155,
            title: 'Sunset walk outdoors',
            categoryId: 'vitality',
            subCategoryId: 'vitality-move',
            note: 'Unplug and catch fresh air before dinner.',
            completed: false
          },
          {
            id: createId('pl'),
            startMin: 1260,
            endMin: 1335,
            title: 'Quiet reading before sleep',
            categoryId: 'mind',
            subCategoryId: 'mind-read',
            note: 'Read 25 pages of non-work book with warm tea.',
            completed: false
          }
        ]
      : []

    days.push({
      schemaVersion: 1,
      date: dateKey,
      headline: HEADLINES[idx % HEADLINES.length],
      reflection: idx % 3 === 0 ? REFLECTIONS[(idx / 3) % REFLECTIONS.length] : '',
      updatedAt: new Date().toISOString(),
      traces,
      plans: samplePlans
    })
  }

  return days
}
