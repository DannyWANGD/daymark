import { contextBridge, ipcRenderer } from 'electron'
import type {
  AIPlanRequest,
  AppSettings,
  Category,
  DailyAnchor,
  DaymarkAPI,
  DayRecord,
  ExportRequest,
  HorizonGoal,
  VaultChangePayload
} from '@shared/types'

const api: DaymarkAPI = {
  getBootstrap: () => ipcRenderer.invoke('daymark:get-bootstrap'),
  selectVaultFolder: () => ipcRenderer.invoke('daymark:select-vault-folder'),
  initializeVault: (vaultPath: string, seedSample: boolean) =>
    ipcRenderer.invoke('daymark:initialize-vault', vaultPath, seedSample),
  openVaultInExplorer: () => ipcRenderer.invoke('daymark:open-vault-in-explorer'),

  loadDay: (date: string) => ipcRenderer.invoke('daymark:load-day', date),
  loadDaysRange: (startDate: string, endDate: string) =>
    ipcRenderer.invoke('daymark:load-days-range', startDate, endDate),
  loadYearDays: (year: number) => ipcRenderer.invoke('daymark:load-year-days', year),
  saveDay: (day: DayRecord) => ipcRenderer.invoke('daymark:save-day', day),
  listDates: () => ipcRenderer.invoke('daymark:list-dates'),

  submitQuickTrace: (input: string, fallbackCategoryId?: string, subCategoryId?: string | null) =>
    ipcRenderer.invoke('daymark:submit-quick-trace', input, fallbackCategoryId, subCategoryId),
  stopOngoingTrace: (offsetMinutes?: number) =>
    ipcRenderer.invoke('daymark:stop-ongoing-trace', offsetMinutes),

  saveCategories: (categories: Category[]) => ipcRenderer.invoke('daymark:save-categories', categories),
  saveSettings: (settings: AppSettings) => ipcRenderer.invoke('daymark:save-settings', settings),
  saveAnchors: (anchors: DailyAnchor[]) => ipcRenderer.invoke('daymark:save-anchors', anchors),
  saveGoals: (goals: HorizonGoal[]) => ipcRenderer.invoke('daymark:save-goals', goals),
  importIcsCalendar: () => ipcRenderer.invoke('daymark:import-ics-calendar'),
  clearIcsCalendar: () => ipcRenderer.invoke('daymark:clear-ics-calendar'),
  loadCalendarEvents: (startDate: string, endDate: string) =>
    ipcRenderer.invoke('daymark:load-calendar-events', startDate, endDate),

  pickAndAttachMedia: (date: string, traceId: string) =>
    ipcRenderer.invoke('daymark:pick-and-attach-media', date, traceId),
  savePastedImage: (date: string, traceId: string, dataUrl: string, ext?: string) =>
    ipcRenderer.invoke('daymark:save-pasted-image', date, traceId, dataUrl, ext),
  deleteAttachment: (relPath: string) => ipcRenderer.invoke('daymark:delete-attachment', relPath),
  listAllMedia: () => ipcRenderer.invoke('daymark:list-all-media'),

  searchVault: (query: string) => ipcRenderer.invoke('daymark:search-vault', query),
  exportArchive: (req: ExportRequest) => ipcRenderer.invoke('daymark:export-archive', req),

  generateAIReflection: (days: DayRecord[], rangeLabel: string) =>
    ipcRenderer.invoke('daymark:generate-ai-reflection', days, rangeLabel),
  generateDailyReviewAI: (day: DayRecord) =>
    ipcRenderer.invoke('daymark:generate-daily-review-ai', day),
  loadSavedDailyReview: (date: string) =>
    ipcRenderer.invoke('daymark:load-saved-daily-review', date),
  generateWeeklyReviewAI: (days: DayRecord[], periodKey: string, periodLabel: string) =>
    ipcRenderer.invoke('daymark:generate-weekly-review-ai', days, periodKey, periodLabel),
  generateMonthlyReviewAI: (days: DayRecord[], periodKey: string, periodLabel: string) =>
    ipcRenderer.invoke('daymark:generate-monthly-review-ai', days, periodKey, periodLabel),
  loadSavedWeeklyReview: (periodKey: string) =>
    ipcRenderer.invoke('daymark:load-saved-weekly-review', periodKey),
  loadSavedMonthlyReview: (periodKey: string) =>
    ipcRenderer.invoke('daymark:load-saved-monthly-review', periodKey),
  listSavedWeeklyReviews: () => ipcRenderer.invoke('daymark:list-saved-weekly-reviews'),
  listSavedMonthlyReviews: () => ipcRenderer.invoke('daymark:list-saved-monthly-reviews'),
  listJournalDays: () => ipcRenderer.invoke('daymark:list-journal-days'),
  generateMonthlyLetterAI: (days: DayRecord[], monthLabel: string) =>
    ipcRenderer.invoke('daymark:generate-monthly-letter-ai', days, monthLabel),
  planMyDayAI: (date: string, intentions: string, recentDays: DayRecord[], existingDay: DayRecord) =>
    ipcRenderer.invoke('daymark:plan-my-day-ai', date, intentions, recentDays, existingDay),
  refineDayPlanAI: (req: AIPlanRequest) => ipcRenderer.invoke('daymark:refine-day-plan-ai', req),
  askArchiveAI: (days: DayRecord[], rangeLabel: string, question: string) =>
    ipcRenderer.invoke('daymark:ask-archive-ai', days, rangeLabel, question),
  parseNaturalLogAI: (text: string, date: string) =>
    ipcRenderer.invoke('daymark:parse-natural-log-ai', text, date),
  generateHeadlineAI: (day: DayRecord) => ipcRenderer.invoke('daymark:generate-headline-ai', day),
  testAIConnection: (config) => ipcRenderer.invoke('daymark:test-ai-connection', config),

  windowMinimize: () => ipcRenderer.invoke('daymark:window-minimize'),
  windowToggleMaximize: () => ipcRenderer.invoke('daymark:window-toggle-maximize'),
  windowClose: () => ipcRenderer.invoke('daymark:window-close'),
  hideQuickTrace: () => ipcRenderer.invoke('daymark:hide-quick-trace'),
  openQuickTrace: () => ipcRenderer.invoke('daymark:open-quick-trace'),

  onVaultChanged: (listener: (payload: VaultChangePayload) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, payload: VaultChangePayload) => {
      listener(payload)
    }
    ipcRenderer.on('daymark:vault-changed', wrapped)
    return () => {
      ipcRenderer.removeListener('daymark:vault-changed', wrapped)
    }
  },
  onSystemResume: (listener: () => void) => {
    const wrapped = () => listener()
    ipcRenderer.on('daymark:system-resume', wrapped)
    return () => {
      ipcRenderer.removeListener('daymark:system-resume', wrapped)
    }
  }
}

contextBridge.exposeInMainWorld('daymark', api)
