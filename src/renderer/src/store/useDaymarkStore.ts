import { create } from 'zustand'
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from '@shared/defaults'
import { applyStreamSwitch, closeOngoingTraces, parseStreamInput } from '@shared/streamParser'
import { clampMinute, createId, getNowMinutes, toDateKey } from '@shared/time'
import type {
  AIParsedTraceDraft,
  AppBootstrap,
  AppSettings,
  Category,
  DayRecord,
  MediaAttachment,
  TraceEntry
} from '@shared/types'

export type NavView = 'today' | 'chronicle' | 'review' | 'pillars' | 'settings'

interface ToastState {
  id: number
  message: string
}

interface DaymarkState {
  loading: boolean
  vaultPath: string | null
  defaultVaultPath: string
  categories: Category[]
  settings: AppSettings
  availableDates: string[]

  activeView: NavView
  selectedDate: string
  day: DayRecord | null
  selectedTraceId: string | null
  rightPaneMode: 'stream' | 'inspector'
  undoStack: DayRecord[]
  redoStack: DayRecord[]
  toast: ToastState | null
  revision: number

  bootstrap: () => Promise<void>
  initializeVault: (vaultPath: string, seedSample: boolean) => Promise<void>
  setActiveView: (view: NavView) => void
  selectDate: (date: string, openTodayView?: boolean) => Promise<void>
  reloadSelectedDay: () => Promise<void>
  selectTrace: (traceId: string | null) => void
  setRightPaneMode: (mode: 'stream' | 'inspector') => void

  commitDayChange: (nextDay: DayRecord, recordUndo?: boolean) => Promise<void>
  undo: () => Promise<void>
  redo: () => Promise<void>

  updateHeadline: (headline: string) => Promise<void>
  updateReflection: (reflection: string) => Promise<void>
  addTimelineTrace: (startMin: number, endMin: number, categoryId?: string) => Promise<TraceEntry | null>
  updateTrace: (traceId: string, patch: Partial<TraceEntry>, recordUndo?: boolean) => Promise<void>
  duplicateTrace: (traceId: string, newStartMin: number) => Promise<void>
  deleteTrace: (traceId: string) => Promise<void>
  submitStreamLine: (rawInput: string, fallbackCategoryId?: string) => Promise<void>
  importParsedTraces: (drafts: AIParsedTraceDraft[]) => Promise<void>
  stopOngoingTrace: () => Promise<void>

  attachMediaDialog: (traceId: string) => Promise<void>
  pasteMediaImage: (traceId: string, dataUrl: string) => Promise<void>
  removeAttachment: (traceId: string, attachment: MediaAttachment) => Promise<void>

  saveCategories: (categories: Category[]) => Promise<void>
  saveSettings: (settings: AppSettings) => Promise<void>
  toggleTheme: () => Promise<void>
  cycleFontPreset: () => Promise<void>
  showToast: (message: string) => void
  applyBootstrap: (b: AppBootstrap) => void
}

function applyAppearanceToDocument(settings: Pick<AppSettings, 'theme' | 'fontPreset'>): void {
  document.documentElement.setAttribute('data-theme', settings.theme)
  const preset = settings.fontPreset || 'editorial'
  document.documentElement.setAttribute('data-font', preset)
}

export const useDaymarkStore = create<DaymarkState>((set, get) => ({
  loading: true,
  vaultPath: null,
  defaultVaultPath: '',
  categories: DEFAULT_CATEGORIES,
  settings: DEFAULT_SETTINGS,
  availableDates: [],

  activeView: 'today',
  selectedDate: toDateKey(),
  day: null,
  selectedTraceId: null,
  rightPaneMode: 'stream',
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
        const day = await window.daymark.loadDay(get().selectedDate)
        set({ day, loading: false })
      } else {
        set({ day: null, loading: false })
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
    const day = await window.daymark.loadDay(todayKey)
    set({
      selectedDate: todayKey,
      day,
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
      undoStack: prevDate === date ? get().undoStack : [],
      redoStack: prevDate === date ? get().redoStack : [],
      activeView: openTodayView ? 'today' : get().activeView
    })
    if (get().vaultPath) {
      const day = await window.daymark.loadDay(date)
      set({ day })
    }
  },

  reloadSelectedDay: async () => {
    const { vaultPath, selectedDate } = get()
    if (!vaultPath) return
    const [day, dates, bootstrap] = await Promise.all([
      window.daymark.loadDay(selectedDate),
      window.daymark.listDates(),
      window.daymark.getBootstrap()
    ])
    applyAppearanceToDocument(bootstrap.settings)
    set((s) => ({
      day,
      availableDates: dates,
      categories: bootstrap.categories,
      settings: bootstrap.settings,
      revision: s.revision + 1
    }))
  },

  selectTrace: (traceId) => {
    set({
      selectedTraceId: traceId,
      rightPaneMode: traceId ? 'inspector' : 'stream'
    })
  },

  setRightPaneMode: (mode) => set({ rightPaneMode: mode }),

  commitDayChange: async (nextDay, recordUndo = true) => {
    const prev = get().day
    const nextUndo =
      recordUndo && prev ? [...get().undoStack.slice(-39), structuredClone(prev)] : get().undoStack

    set((s) => ({
      day: nextDay,
      undoStack: nextUndo,
      redoStack: recordUndo ? [] : s.redoStack,
      revision: s.revision + 1
    }))

    const saved = await window.daymark.saveDay(nextDay)
    const dates = get().availableDates
    const nextDates = dates.includes(saved.date) ? dates : [...dates, saved.date].sort()
    set({ day: saved, availableDates: nextDates })
  },

  undo: async () => {
    const { undoStack, day, redoStack } = get()
    if (undoStack.length === 0 || !day) return
    const previous = undoStack[undoStack.length - 1]
    set({
      day: previous,
      undoStack: undoStack.slice(0, -1),
      redoStack: [...redoStack.slice(-39), structuredClone(day)]
    })
    await window.daymark.saveDay(previous)
    get().showToast('Undid last change')
  },

  redo: async () => {
    const { redoStack, day, undoStack } = get()
    if (redoStack.length === 0 || !day) return
    const next = redoStack[redoStack.length - 1]
    set({
      day: next,
      redoStack: redoStack.slice(0, -1),
      undoStack: [...undoStack.slice(-39), structuredClone(day)]
    })
    await window.daymark.saveDay(next)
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

  addTimelineTrace: async (startMin, endMin, categoryId) => {
    const { day, categories } = get()
    if (!day) return null
    const nowIso = new Date().toISOString()
    const entry: TraceEntry = {
      id: createId('tr'),
      startMin: clampMinute(startMin, 1435),
      endMin: clampMinute(Math.max(startMin + 15, endMin), 1440),
      isOngoing: false,
      title: 'New trace',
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
      ...day,
      traces: [...day.traces, entry].sort((a, b) => a.startMin - b.startMin)
    }
    await get().commitDayChange(nextDay, true)
    set({ selectedTraceId: entry.id, rightPaneMode: 'inspector' })
    return entry
  },

  updateTrace: async (traceId, patch, recordUndo = true) => {
    const day = get().day
    if (!day) return
    const nowIso = new Date().toISOString()
    const traces = day.traces
      .map((t) => (t.id === traceId ? { ...t, ...patch, updatedAt: nowIso } : t))
      .sort((a, b) => a.startMin - b.startMin)
    await get().commitDayChange({ ...day, traces }, recordUndo)
  },

  duplicateTrace: async (traceId, newStartMin) => {
    const day = get().day
    if (!day) return
    const orig = day.traces.find((t) => t.id === traceId)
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
      { ...day, traces: [...day.traces, clone].sort((a, b) => a.startMin - b.startMin) },
      true
    )
    set({ selectedTraceId: clone.id, rightPaneMode: 'inspector' })
    get().showToast('Duplicated trace')
  },

  deleteTrace: async (traceId) => {
    const day = get().day
    if (!day) return
    const traces = day.traces.filter((t) => t.id !== traceId)
    await get().commitDayChange({ ...day, traces }, true)
    if (get().selectedTraceId === traceId) {
      set({ selectedTraceId: null, rightPaneMode: 'stream' })
    }
  },

  submitStreamLine: async (rawInput, fallbackCategoryId) => {
    const { day, categories, selectedDate } = get()
    if (!day || !rawInput.trim()) return
    const isToday = selectedDate === toDateKey()
    const parsed = parseStreamInput(rawInput, categories, getNowMinutes(), fallbackCategoryId)
    const traces = applyStreamSwitch(day.traces, parsed, {
      isToday,
      source: 'stream'
    })
    await get().commitDayChange({ ...day, traces }, true)
    get().showToast(`Marked "${parsed.title}"`)
  },

  importParsedTraces: async (drafts) => {
    const day = get().day
    if (!day || drafts.length === 0) return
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
    const traces = [...day.traces, ...added].sort((a, b) => a.startMin - b.startMin)
    await get().commitDayChange({ ...day, traces }, true)
    get().showToast(`Added ${added.length} trace${added.length > 1 ? 's' : ''} from AI backfill`)
  },

  stopOngoingTrace: async () => {
    const day = get().day
    if (!day) return
    const traces = closeOngoingTraces(day.traces, getNowMinutes())
    await get().commitDayChange({ ...day, traces }, true)
    get().showToast('Completed active trace')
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
    get().showToast('Saved pillars')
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
