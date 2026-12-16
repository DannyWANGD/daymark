import { create } from 'zustand'
import { DEFAULT_ANCHORS, DEFAULT_CATEGORIES, DEFAULT_GOALS, DEFAULT_SETTINGS } from '@shared/defaults'
import { applyStreamSwitch, closeOngoingTraces, parseStreamInput } from '@shared/streamParser'
import { addDays, clampMinute, createId, getNowMinutes, toDateKey } from '@shared/time'
import type {
  AIParsedTraceDraft,
  AppBootstrap,
  AppSettings,
  CalendarOverlayEvent,
  Category,
  DailyAnchor,
  DayRecord,
  HorizonGoal,
  MediaAttachment,
  PlanBlock,
  TraceEntry
} from '@shared/types'

export type NavView = 'today' | 'chronicle' | 'review' | 'horizons' | 'pillars' | 'settings'

interface ToastState {
  id: number
  message: string
}

interface UndoEntry {
  date: string
  snapshot: DayRecord
}

interface DaymarkState {
  loading: boolean
  vaultPath: string | null
  defaultVaultPath: string
  categories: Category[]
  anchors: DailyAnchor[]
  goals: HorizonGoal[]
  hasCalendarIcs: boolean
  settings: AppSettings
  availableDates: string[]

  activeView: NavView
  selectedDate: string
  day: DayRecord | null
  companionDay: DayRecord | null // Previous day shown beside selectedDate in 2-Day mode
  calendarEvents: CalendarOverlayEvent[]

  selectedTraceId: string | null
  rightPaneMode: 'stream' | 'inspector'
  commandPaletteOpen: boolean
  planModalOpen: boolean

  undoStack: UndoEntry[]
  redoStack: UndoEntry[]
  toast: ToastState | null
  revision: number

  bootstrap: () => Promise<void>
  initializeVault: (vaultPath: string, seedSample: boolean) => Promise<void>
  setActiveView: (view: NavView) => void
  selectDate: (date: string, openTodayView?: boolean) => Promise<void>
  reloadSelectedDay: () => Promise<void>
  selectTrace: (traceId: string | null, dateOverride?: string) => void
  setRightPaneMode: (mode: 'stream' | 'inspector') => void
  setCommandPaletteOpen: (open: boolean) => void
  setPlanModalOpen: (open: boolean) => void

  getDayRecord: (date: string) => DayRecord | null
  commitDayChange: (nextDay: DayRecord, recordUndo?: boolean) => Promise<void>
  undo: () => Promise<void>
  redo: () => Promise<void>

  updateHeadline: (headline: string) => Promise<void>
  updateReflection: (reflection: string) => Promise<void>
  addTimelineTrace: (
    startMin: number,
    endMin: number,
    categoryId?: string,
    targetDate?: string,
    title?: string
  ) => Promise<TraceEntry | null>
  updateTrace: (
    traceId: string,
    patch: Partial<TraceEntry>,
    recordUndo?: boolean,
    targetDate?: string
  ) => Promise<void>
  duplicateTrace: (traceId: string, newStartMin: number, targetDate?: string) => Promise<void>
  deleteTrace: (traceId: string, targetDate?: string) => Promise<void>
  submitStreamLine: (
    rawInput: string,
    fallbackCategoryId?: string,
    subCategoryId?: string | null
  ) => Promise<void>
  importParsedTraces: (drafts: AIParsedTraceDraft[], targetDate?: string) => Promise<void>
  stopOngoingTrace: (offsetMinutes?: number) => Promise<void>

  // Plan blocks (optional Plan vs. Actual track)
  addPlanBlock: (
    startMin: number,
    endMin: number,
    categoryId?: string,
    targetDate?: string,
    title?: string
  ) => Promise<void>
  importPlanDrafts: (drafts: AIParsedTraceDraft[], targetDate?: string) => Promise<void>
  updatePlanBlock: (planId: string, patch: Partial<PlanBlock>, targetDate?: string) => Promise<void>
  deletePlanBlock: (planId: string, targetDate?: string) => Promise<void>
  promotePlanToActual: (planId: string, targetDate?: string) => Promise<void>
  promoteIcsToActual: (ev: CalendarOverlayEvent) => Promise<void>

  // Daily Anchors
  applyAnchorsToDate: (targetDate?: string, singleAnchorId?: string) => Promise<number>
  saveAnchors: (anchors: DailyAnchor[]) => Promise<void>

  // Horizons Goals
  saveGoals: (goals: HorizonGoal[]) => Promise<void>

  // Media
  attachMediaDialog: (traceId: string) => Promise<void>
  pasteMediaImage: (traceId: string, dataUrl: string) => Promise<void>
  removeAttachment: (traceId: string, attachment: MediaAttachment) => Promise<void>

  // Settings & Appearance
  saveCategories: (categories: Category[]) => Promise<void>
  saveSettings: (settings: AppSettings) => Promise<void>
  toggleTheme: () => Promise<void>
  togglePlanTrack: () => Promise<void>
  toggleTodayColumns: () => Promise<void>
  cycleFontPreset: () => Promise<void>
  showToast: (message: string) => void
  applyBootstrap: (b: AppBootstrap) => void
}

function applyAppearanceToDocument(settings: Pick<AppSettings, 'theme' | 'fontPreset'>): void {
  document.documentElement.setAttribute('data-theme', settings.theme)
  document.documentElement.setAttribute('data-font', settings.fontPreset || 'editorial')
}

export const useDaymarkStore = create<DaymarkState>((set, get) => ({
  loading: true,
  vaultPath: null,
  defaultVaultPath: '',
  categories: DEFAULT_CATEGORIES,
  anchors: DEFAULT_ANCHORS,
  goals: DEFAULT_GOALS,
  hasCalendarIcs: false,
  settings: DEFAULT_SETTINGS,
  availableDates: [],

  activeView: 'today',
  selectedDate: toDateKey(),
  day: null,
  companionDay: null,
  calendarEvents: [],

  selectedTraceId: null,
  rightPaneMode: 'stream',
  commandPaletteOpen: false,
  planModalOpen: false,

  undoStack: [],
  redoStack: [],
  toast: null,
  revision: 0,

  applyBootstrap: (b) => {
    applyAppearanceToDocument(b.settings)
    set({
      vaultPath: b.vaultPath,
      defaultVaultPath: b.defaultVaultPath,
      categories: b.categories,
      anchors: b.anchors || DEFAULT_ANCHORS,
      goals: b.goals || DEFAULT_GOALS,
      hasCalendarIcs: Boolean(b.hasCalendarIcs),
      settings: b.settings,
      availableDates: b.availableDates
    })
  },

  bootstrap: async () => {
    set({ loading: true })
    try {
      const b = await window.daymark.getBootstrap()
      get().applyBootstrap(b)
      if (b.vaultPath) {
        const sel = get().selectedDate
        const prev = addDays(sel, -1)
        const [day, companionDay, calendarEvents] = await Promise.all([
          window.daymark.loadDay(sel),
          window.daymark.loadDay(prev),
          b.hasCalendarIcs ? window.daymark.loadCalendarEvents(prev, sel) : Promise.resolve([])
        ])
        set({ day, companionDay, calendarEvents, loading: false })
      } else {
        set({ day: null, companionDay: null, calendarEvents: [], loading: false })
      }
    } catch (err) {
      console.error('Bootstrap failed:', err)
      set({ loading: false })
    }
  },

  initializeVault: async (vaultPath, seedSample) => {
    set({ loading: true })
    const b = await window.daymark.initializeVault(vaultPath, seedSample)
    get().applyBootstrap(b)
    const todayKey = toDateKey()
    const prevKey = addDays(todayKey, -1)
    const [day, companionDay] = await Promise.all([
      window.daymark.loadDay(todayKey),
      window.daymark.loadDay(prevKey)
    ])
    set({
      selectedDate: todayKey,
      day,
      companionDay,
      loading: false,
      activeView: 'today',
      undoStack: [],
      redoStack: []
    })
    get().showToast(seedSample ? 'Vault ready with 14-day sample archive' : 'Local vault ready')
  },

  setActiveView: (view) => set({ activeView: view }),

  selectDate: async (date, openTodayView = false) => {
    const prevDate = get().selectedDate
    set({
      selectedDate: date,
      selectedTraceId: prevDate === date ? get().selectedTraceId : null,
      rightPaneMode: prevDate === date ? get().rightPaneMode : 'stream',
      activeView: openTodayView ? 'today' : get().activeView
    })
    if (get().vaultPath) {
      const compDate = addDays(date, -1)
      const [day, companionDay, calendarEvents] = await Promise.all([
        window.daymark.loadDay(date),
        window.daymark.loadDay(compDate),
        get().hasCalendarIcs ? window.daymark.loadCalendarEvents(compDate, date) : Promise.resolve([])
      ])
      set({ day, companionDay, calendarEvents })
    }
  },

  reloadSelectedDay: async () => {
    const { vaultPath, selectedDate } = get()
    if (!vaultPath) return
    const compDate = addDays(selectedDate, -1)
    const [day, companionDay, dates, bootstrap] = await Promise.all([
      window.daymark.loadDay(selectedDate),
      window.daymark.loadDay(compDate),
      window.daymark.listDates(),
      window.daymark.getBootstrap()
    ])
    const calendarEvents = bootstrap.hasCalendarIcs
      ? await window.daymark.loadCalendarEvents(compDate, selectedDate)
      : []
    applyAppearanceToDocument(bootstrap.settings)
    set((s) => ({
      day,
      companionDay,
      calendarEvents,
      availableDates: dates,
      categories: bootstrap.categories,
      anchors: bootstrap.anchors || DEFAULT_ANCHORS,
      goals: bootstrap.goals || DEFAULT_GOALS,
      hasCalendarIcs: Boolean(bootstrap.hasCalendarIcs),
      settings: bootstrap.settings,
      revision: s.revision + 1
    }))
  },

  selectTrace: (traceId, dateOverride) => {
    if (dateOverride && dateOverride !== get().selectedDate) {
      // Focus the clicked column's date and select the trace smoothly
      const currentCompanion = get().companionDay
      if (currentCompanion && currentCompanion.date === dateOverride) {
        const compPrev = addDays(dateOverride, -1)
        set({
          selectedDate: dateOverride,
          day: currentCompanion,
          selectedTraceId: traceId,
          rightPaneMode: traceId ? 'inspector' : 'stream'
        })
        void window.daymark.loadDay(compPrev).then((c) => {
          if (get().selectedDate === dateOverride) set({ companionDay: c })
        })
        return
      }
      void get()
        .selectDate(dateOverride)
        .then(() => {
          set({ selectedTraceId: traceId, rightPaneMode: traceId ? 'inspector' : 'stream' })
        })
      return
    }
    set({
      selectedTraceId: traceId,
      rightPaneMode: traceId ? 'inspector' : 'stream'
    })
  },

  setRightPaneMode: (mode) => set({ rightPaneMode: mode }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setPlanModalOpen: (open) => set({ planModalOpen: open }),

  getDayRecord: (date) => {
    const { day, companionDay } = get()
    if (day && day.date === date) return day
    if (companionDay && companionDay.date === date) return companionDay
    return null
  },

  commitDayChange: async (nextDay, recordUndo = true) => {
    const prev = get().getDayRecord(nextDay.date)
    const nextUndo =
      recordUndo && prev
        ? [...get().undoStack.slice(-39), { date: prev.date, snapshot: structuredClone(prev) }]
        : get().undoStack

    set((s) => ({
      day: s.day?.date === nextDay.date ? nextDay : s.day,
      companionDay: s.companionDay?.date === nextDay.date ? nextDay : s.companionDay,
      undoStack: nextUndo,
      redoStack: recordUndo ? [] : s.redoStack
    }))

    const saved = await window.daymark.saveDay(nextDay)
    const dates = get().availableDates
    const nextDates = dates.includes(saved.date) ? dates : [...dates, saved.date].sort()
    // Increment revision ONLY AFTER disk write has atomically completed!
    set((s) => ({
      day: s.day?.date === saved.date ? saved : s.day,
      companionDay: s.companionDay?.date === saved.date ? saved : s.companionDay,
      availableDates: nextDates,
      revision: s.revision + 1
    }))
  },

  undo: async () => {
    const { undoStack, redoStack } = get()
    if (undoStack.length === 0) return
    const last = undoStack[undoStack.length - 1]
    const current = get().getDayRecord(last.date)
    set((s) => ({
      day: s.day?.date === last.date ? last.snapshot : s.day,
      companionDay: s.companionDay?.date === last.date ? last.snapshot : s.companionDay,
      undoStack: undoStack.slice(0, -1),
      redoStack: current
        ? [...redoStack.slice(-39), { date: last.date, snapshot: structuredClone(current) }]
        : redoStack,
      revision: s.revision + 1
    }))
    await window.daymark.saveDay(last.snapshot)
    get().showToast('Undid last change')
  },

  redo: async () => {
    const { redoStack, undoStack } = get()
    if (redoStack.length === 0) return
    const next = redoStack[redoStack.length - 1]
    const current = get().getDayRecord(next.date)
    set((s) => ({
      day: s.day?.date === next.date ? next.snapshot : s.day,
      companionDay: s.companionDay?.date === next.date ? next.snapshot : s.companionDay,
      redoStack: redoStack.slice(0, -1),
      undoStack: current
        ? [...undoStack.slice(-39), { date: next.date, snapshot: structuredClone(current) }]
        : undoStack,
      revision: s.revision + 1
    }))
    await window.daymark.saveDay(next.snapshot)
    get().showToast('Redid change')
  },

  updateHeadline: async (headline) => {
    const day = get().day
    if (!day) return
    await get().commitDayChange({ ...day, headline }, false)
  },

  updateReflection: async (reflection) => {
    const day = get().day
    if (!day) return
    await get().commitDayChange({ ...day, reflection }, false)
  },

  addTimelineTrace: async (startMin, endMin, categoryId, targetDate, title = 'New trace') => {
    const dateKey = targetDate || get().selectedDate
    const record = get().getDayRecord(dateKey) || (await window.daymark.loadDay(dateKey))
    const { categories } = get()
    const nowIso = new Date().toISOString()
    const entry: TraceEntry = {
      id: createId('tr'),
      startMin: clampMinute(startMin, 1435),
      endMin: clampMinute(Math.max(startMin + 15, endMin), 1440),
      isOngoing: false,
      title,
      categoryId: categoryId || categories[0]?.id || 'craft',
      subCategoryId: null,
      note: '',
      energyOverride: null,
      attachments: [],
      source: 'timeline',
      createdAt: nowIso,
      updatedAt: nowIso
    }
    const nextDay: DayRecord = {
      ...record,
      traces: [...record.traces, entry].sort((a, b) => a.startMin - b.startMin)
    }
    await get().commitDayChange(nextDay, true)
    get().selectTrace(entry.id, dateKey)
    return entry
  },

  updateTrace: async (traceId, patch, recordUndo = true, targetDate) => {
    const dateKey = targetDate || get().selectedDate
    const record = get().getDayRecord(dateKey)
    if (!record) return
    const nowIso = new Date().toISOString()
    const traces = record.traces
      .map((t) => (t.id === traceId ? { ...t, ...patch, updatedAt: nowIso } : t))
      .sort((a, b) => a.startMin - b.startMin)
    await get().commitDayChange({ ...record, traces }, recordUndo)
  },

  duplicateTrace: async (traceId, newStartMin, targetDate) => {
    const dateKey = targetDate || get().selectedDate
    const record = get().getDayRecord(dateKey)
    if (!record) return
    const orig = record.traces.find((t) => t.id === traceId)
    if (!orig) return
    const dur = Math.max(15, orig.endMin - orig.startMin)
    const start = clampMinute(newStartMin, 1440 - 15)
    const end = clampMinute(start + dur, 1440)
    const nowIso = new Date().toISOString()
    const clone: TraceEntry = {
      ...orig,
      id: createId('tr'),
      startMin: start,
      endMin: Math.max(start + 10, end),
      isOngoing: false,
      attachments: [],
      createdAt: nowIso,
      updatedAt: nowIso
    }
    await get().commitDayChange(
      { ...record, traces: [...record.traces, clone].sort((a, b) => a.startMin - b.startMin) },
      true
    )
    get().selectTrace(clone.id, dateKey)
    get().showToast('Duplicated trace')
  },

  deleteTrace: async (traceId, targetDate) => {
    const dateKey = targetDate || get().selectedDate
    const record = get().getDayRecord(dateKey)
    if (!record) return
    const traces = record.traces.filter((t) => t.id !== traceId)
    await get().commitDayChange({ ...record, traces }, true)
    if (get().selectedTraceId === traceId) {
      set({ selectedTraceId: null, rightPaneMode: 'stream' })
    }
  },

  submitStreamLine: async (rawInput, fallbackCategoryId, subCategoryId) => {
    const { day, categories, selectedDate } = get()
    if (!day || !rawInput.trim()) return
    const isToday = selectedDate === toDateKey()
    const parsed = parseStreamInput(rawInput, categories, getNowMinutes(), fallbackCategoryId)
    if (!parsed.subCategoryId && subCategoryId) {
      parsed.subCategoryId = subCategoryId
    }
    const traces = applyStreamSwitch(day.traces, parsed, {
      isToday,
      source: 'stream'
    })
    await get().commitDayChange({ ...day, traces }, true)
    get().showToast(`Marked "${parsed.title}"`)
  },

  importParsedTraces: async (drafts, targetDate) => {
    const dateKey = targetDate || get().selectedDate
    const record = get().getDayRecord(dateKey)
    if (!record || drafts.length === 0) return
    const nowIso = new Date().toISOString()
    const added: TraceEntry[] = drafts.map((d) => ({
      id: createId('tr'),
      startMin: clampMinute(d.startMin, 1435),
      endMin: clampMinute(Math.max(d.startMin + 10, d.endMin), 1440),
      isOngoing: false,
      title: d.title,
      categoryId: d.categoryId,
      subCategoryId: null,
      note: d.note || '',
      energyOverride: null,
      attachments: [],
      source: 'stream',
      createdAt: nowIso,
      updatedAt: nowIso
    }))
    const traces = [...record.traces, ...added].sort((a, b) => a.startMin - b.startMin)
    await get().commitDayChange({ ...record, traces }, true)
    get().showToast(`Added ${added.length} trace${added.length > 1 ? 's' : ''} from AI backfill`)
  },

  stopOngoingTrace: async (offsetMinutes = 0) => {
    const day = get().day
    if (!day) return
    const endAt = Math.max(5, getNowMinutes() - Math.max(0, offsetMinutes))
    const traces = closeOngoingTraces(day.traces, endAt)
    await get().commitDayChange({ ...day, traces }, true)
    get().showToast(
      offsetMinutes > 0
        ? `Completed trace (${offsetMinutes}m ago)`
        : 'Completed active trace'
    )
  },

  // ─── Optional Plan vs. Actual Split Track ────────────────────────────────
  addPlanBlock: async (startMin, endMin, categoryId, targetDate, title = 'Planned focus') => {
    const dateKey = targetDate || get().selectedDate
    const record = get().getDayRecord(dateKey) || (await window.daymark.loadDay(dateKey))
    const plan: PlanBlock = {
      id: createId('pl'),
      startMin: clampMinute(startMin, 1435),
      endMin: clampMinute(Math.max(startMin + 15, endMin), 1440),
      title,
      categoryId: categoryId || get().categories[0]?.id || 'craft',
      completed: false
    }
    const plans = [...(record.plans || []), plan].sort((a, b) => a.startMin - b.startMin)
    await get().commitDayChange({ ...record, plans }, true)
  },

  importPlanDrafts: async (drafts, targetDate) => {
    const dateKey = targetDate || get().selectedDate
    const record = get().getDayRecord(dateKey) || (await window.daymark.loadDay(dateKey))
    if (drafts.length === 0) return
    const added: PlanBlock[] = drafts.map((d) => ({
      id: createId('pl'),
      startMin: clampMinute(d.startMin, 1435),
      endMin: clampMinute(Math.max(d.startMin + 15, d.endMin), 1440),
      title: d.title,
      categoryId: d.categoryId,
      note: d.note || '',
      completed: false
    }))
    const plans = [...(record.plans || []), ...added].sort((a, b) => a.startMin - b.startMin)
    await get().commitDayChange({ ...record, plans }, true)
    if (!get().settings.showPlanTrack) {
      await get().saveSettings({ ...get().settings, showPlanTrack: true })
    }
    get().showToast(`Placed ${added.length} gentle plan blocks on ${dateKey}`)
  },

  updatePlanBlock: async (planId, patch, targetDate) => {
    const dateKey = targetDate || get().selectedDate
    const record = get().getDayRecord(dateKey)
    if (!record) return
    const plans = (record.plans || [])
      .map((p) => (p.id === planId ? { ...p, ...patch } : p))
      .sort((a, b) => a.startMin - b.startMin)
    await get().commitDayChange({ ...record, plans }, true)
  },

  deletePlanBlock: async (planId, targetDate) => {
    const dateKey = targetDate || get().selectedDate
    const record = get().getDayRecord(dateKey)
    if (!record) return
    const plans = (record.plans || []).filter((p) => p.id !== planId)
    await get().commitDayChange({ ...record, plans }, true)
  },

  promotePlanToActual: async (planId, targetDate) => {
    const dateKey = targetDate || get().selectedDate
    const record = get().getDayRecord(dateKey)
    if (!record) return
    const plan = (record.plans || []).find((p) => p.id === planId)
    if (!plan) return
    const nowIso = new Date().toISOString()
    const trace: TraceEntry = {
      id: createId('tr'),
      startMin: plan.startMin,
      endMin: plan.endMin,
      isOngoing: false,
      title: plan.title,
      categoryId: plan.categoryId,
      subCategoryId: null,
      note: plan.note || '',
      energyOverride: null,
      attachments: [],
      source: 'plan',
      createdAt: nowIso,
      updatedAt: nowIso
    }
    const plans = (record.plans || []).map((p) => (p.id === planId ? { ...p, completed: true } : p))
    const traces = [...record.traces, trace].sort((a, b) => a.startMin - b.startMin)
    await get().commitDayChange({ ...record, plans, traces }, true)
    get().selectTrace(trace.id, dateKey)
    get().showToast(`Marked "${plan.title}" as actual`)
  },

  promoteIcsToActual: async (ev) => {
    const record = get().getDayRecord(ev.date) || (await window.daymark.loadDay(ev.date))
    const nowIso = new Date().toISOString()
    const trace: TraceEntry = {
      id: createId('tr'),
      startMin: ev.startMin,
      endMin: ev.endMin,
      isOngoing: false,
      title: ev.title,
      categoryId: get().categories[0]?.id || 'craft',
      subCategoryId: null,
      note: ev.location ? `Location: ${ev.location}` : '',
      energyOverride: null,
      attachments: [],
      source: 'ics',
      createdAt: nowIso,
      updatedAt: nowIso
    }
    const traces = [...record.traces, trace].sort((a, b) => a.startMin - b.startMin)
    await get().commitDayChange({ ...record, traces }, true)
    get().selectTrace(trace.id, ev.date)
    get().showToast(`Logged "${ev.title}" from calendar`)
  },

  // ─── Daily Anchors ───────────────────────────────────────────────────────
  applyAnchorsToDate: async (targetDate, singleAnchorId) => {
    const dateKey = targetDate || get().selectedDate
    const record = get().getDayRecord(dateKey) || (await window.daymark.loadDay(dateKey))
    const candidates = singleAnchorId
      ? get().anchors.filter((a) => a.id === singleAnchorId)
      : get().anchors.filter((a) => a.enabled)

    const nowIso = new Date().toISOString()
    const added: TraceEntry[] = []

    for (const anc of candidates) {
      // Skip if it significantly overlaps an existing trace (unless applying a single explicit anchor)
      const overlaps =
        !singleAnchorId &&
        record.traces.some((t) => Math.max(t.startMin, anc.startMin) < Math.min(t.endMin, anc.endMin))
      if (overlaps) continue
      added.push({
        id: createId('tr'),
        startMin: anc.startMin,
        endMin: anc.endMin,
        isOngoing: false,
        title: anc.title,
        categoryId: anc.categoryId,
        subCategoryId: anc.subCategoryId || null,
        note: '',
        energyOverride: null,
        attachments: [],
        source: 'anchor',
        createdAt: nowIso,
        updatedAt: nowIso
      })
    }

    if (added.length === 0) {
      get().showToast('All anchor hours already have traces')
      return 0
    }

    const traces = [...record.traces, ...added].sort((a, b) => a.startMin - b.startMin)
    await get().commitDayChange({ ...record, traces }, true)
    get().showToast(`Stamped ${added.length} daily anchor${added.length > 1 ? 's' : ''}`)
    return added.length
  },

  saveAnchors: async (anchors) => {
    const saved = await window.daymark.saveAnchors(anchors)
    set((s) => ({ anchors: saved, revision: s.revision + 1 }))
    get().showToast('Saved daily anchors')
  },

  saveGoals: async (goals) => {
    const saved = await window.daymark.saveGoals(goals)
    set((s) => ({ goals: saved, revision: s.revision + 1 }))
    get().showToast('Saved horizons')
  },

  attachMediaDialog: async (traceId) => {
    const day = get().day
    if (!day) return
    const added = await window.daymark.pickAndAttachMedia(day.date, traceId)
    if (added.length === 0) return
    const target = day.traces.find((t) => t.id === traceId)
    if (!target) return
    await get().updateTrace(traceId, { attachments: [...target.attachments, ...added] }, true)
    get().showToast(`Attached ${added.length} image${added.length > 1 ? 's' : ''}`)
  },

  pasteMediaImage: async (traceId, dataUrl) => {
    const day = get().day
    if (!day) return
    const target = day.traces.find((t) => t.id === traceId)
    if (!target) return
    const att = await window.daymark.savePastedImage(day.date, traceId, dataUrl)
    await get().updateTrace(traceId, { attachments: [...target.attachments, att] }, true)
    get().showToast('Pasted image into local vault')
  },

  removeAttachment: async (traceId, attachment) => {
    const day = get().day
    if (!day) return
    const target = day.traces.find((t) => t.id === traceId)
    if (!target) return
    await window.daymark.deleteAttachment(attachment.relPath)
    await get().updateTrace(
      traceId,
      { attachments: target.attachments.filter((a) => a.id !== attachment.id) },
      true
    )
  },

  saveCategories: async (categories) => {
    const saved = await window.daymark.saveCategories(categories)
    set((s) => ({ categories: saved, revision: s.revision + 1 }))
    get().showToast('Saved categories')
  },

  saveSettings: async (settings) => {
    const saved = await window.daymark.saveSettings(settings)
    applyAppearanceToDocument(saved)
    set((s) => ({ settings: saved, revision: s.revision + 1 }))
  },

  toggleTheme: async () => {
    const current = get().settings
    const nextTheme = current.theme === 'alabaster' ? 'obsidian' : 'alabaster'
    const nextSettings: AppSettings = { ...current, theme: nextTheme }
    applyAppearanceToDocument(nextSettings)
    set({ settings: nextSettings })
    if (get().vaultPath) {
      await window.daymark.saveSettings(nextSettings)
    }
  },

  togglePlanTrack: async () => {
    const current = get().settings
    const nextSettings: AppSettings = { ...current, showPlanTrack: !current.showPlanTrack }
    set({ settings: nextSettings })
    if (get().vaultPath) {
      await window.daymark.saveSettings(nextSettings)
    }
    get().showToast(nextSettings.showPlanTrack ? 'Plan vs. Actual track enabled' : 'Single Actual track')
  },

  toggleTodayColumns: async () => {
    const current = get().settings
    const nextCols: 1 | 2 = current.todayColumns === 2 ? 1 : 2
    const nextSettings: AppSettings = { ...current, todayColumns: nextCols }
    set({ settings: nextSettings })
    if (get().vaultPath) {
      await window.daymark.saveSettings(nextSettings)
    }
  },

  cycleFontPreset: async () => {
    const order: AppSettings['fontPreset'][] = ['editorial', 'atelier', 'swiss']
    const labels: Record<AppSettings['fontPreset'], string> = {
      editorial: 'Editorial Journal (Newsreader + Manrope)',
      atelier: 'Geometric Studio (Plus Jakarta + Manrope)',
      swiss: 'Precision Swiss (Geist + Geist Mono)'
    }
    const current = get().settings
    const idx = order.indexOf(current.fontPreset || 'editorial')
    const nextPreset = order[(idx + 1) % order.length]
    const nextSettings: AppSettings = { ...current, fontPreset: nextPreset }
    applyAppearanceToDocument(nextSettings)
    set({ settings: nextSettings })
    if (get().vaultPath) {
      await window.daymark.saveSettings(nextSettings)
    }
    get().showToast(`Typography: ${labels[nextPreset]}`)
  },

  showToast: (message) => {
    const id = Date.now()
    set({ toast: { id, message } })
    setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null })
      }
    }, 2600)
  }
}))
