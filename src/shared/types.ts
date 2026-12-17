export type EnergyLevel = 'high' | 'neutral' | 'low' | 'restorative'

export type ThemeMode = 'alabaster' | 'obsidian'

export type FontPreset = 'editorial' | 'atelier' | 'swiss'

export type TimelineDensity = 'compact' | 'balanced' | 'expanded'

export type AIProviderType = 'none' | 'deepseek' | 'ollama' | 'openai' | 'gemini'

export interface SubCategory {
  id: string
  name: string
}

export interface Category {
  id: string
  name: string
  color: string
  icon: string
  energy: EnergyLevel
  subCategories: SubCategory[]
}

export interface MediaAttachment {
  id: string
  relPath: string
  caption?: string
  createdAt: string
}

export interface TraceEntry {
  id: string
  startMin: number // 0..1439
  endMin: number // 1..1440
  isOngoing?: boolean
  title: string
  categoryId: string
  subCategoryId?: string | null
  note?: string
  energyOverride?: EnergyLevel | null
  attachments: MediaAttachment[]
  source: 'timeline' | 'stream' | 'quick-trace' | 'anchor' | 'plan' | 'ics'
  createdAt: string
  updatedAt: string
}

export interface PlanBlock {
  id: string
  startMin: number
  endMin: number
  title: string
  categoryId: string
  subCategoryId?: string | null
  note?: string
  completed?: boolean
  startedTraceId?: string | null
}

export interface DayRecord {
  schemaVersion: 1
  date: string // YYYY-MM-DD
  headline: string
  reflection: string
  updatedAt: string
  traces: TraceEntry[]
  plans?: PlanBlock[]
}

export interface DailyAnchor {
  id: string
  startMin: number
  endMin: number
  title: string
  categoryId: string
  subCategoryId?: string | null
  enabled: boolean
}

export type HorizonPeriod = 'week' | 'month' | 'year'

export interface HorizonGoal {
  id: string
  title: string
  subtitle?: string
  targetHours: number
  period: HorizonPeriod
  categoryIds: string[] // Fallback if subCategoryIds is empty
  subCategoryIds?: string[] // Preferred precise sub-category bindings (e.g. craft-build, mind-read)
  keywords?: string[] // Optional keyword filter (e.g. ["ROS2", "Navigation"])
  color: string
  createdAt: string
}

export interface CalendarOverlayEvent {
  id: string
  date: string // YYYY-MM-DD
  startMin: number
  endMin: number
  title: string
  location?: string
}

export interface MediaGalleryItem {
  attachment: MediaAttachment
  date: string
  headline: string
  traceId: string
  traceTitle: string
  startMin: number
  endMin: number
  categoryId: string
}

export interface AIReviewConfig {
  enabled: boolean
  provider: AIProviderType
  endpoint: string
  model: string
  apiKey: string
}

export type VaultChangeScope = 'day' | 'review' | 'config' | 'all'

export interface VaultChangePayload {
  scope: VaultChangeScope
  date?: string
  reviewKind?: 'daily' | 'weekly' | 'monthly'
}

export interface AppSettings {
  theme: ThemeMode
  fontPreset: FontPreset
  globalHotkey: string
  snapMinutes: 5 | 15 | 30
  timelineDensity: TimelineDensity
  todayColumns: 1 | 2
  twoDayLeftRatio: number // legacy
  planPaneRatio?: number // 0.24..0.55, default 0.38 (Plan : Actual)
  rightPaneWidth: number // 270..520px, default 340
  sidebarCollapsed?: boolean
  showPlanTrack: boolean
  planTrackInitialized?: boolean
  nudgeIntervalMin: 0 | 60 | 120
  launchAtLogin: boolean
  closeToTray: boolean
  ai: AIReviewConfig
}

export interface AppBootstrap {
  vaultPath: string | null
  defaultVaultPath: string
  hasExistingData: boolean
  categories: Category[]
  anchors: DailyAnchor[]
  goals: HorizonGoal[]
  hasCalendarIcs: boolean
  settings: AppSettings
  availableDates: string[]
}

export interface ExportRequest {
  scope: 'day' | 'month' | 'year' | 'all'
  value?: string // YYYY-MM-DD | YYYY-MM | YYYY
  format: 'markdown' | 'csv' | 'monograph'
}

export interface ExportResult {
  filePath: string
  dayCount: number
  traceCount: number
}

export interface SearchHit {
  date: string
  headline: string
  traceId?: string
  traceTitle?: string
  startMin?: number
  endMin?: number
  categoryId?: string
  snippet: string
}

export interface CuratedSpark {
  kind: 'story' | 'essay' | 'book' | 'quote' | 'idea' | 'curiosity'
  title: string
  authorOrSource?: string
  body: string
  url?: string
}

export interface DailyReviewResult {
  kind: 'daily'
  date: string // YYYY-MM-DD
  generatedAt: string
  headlineSuggestion: string
  reflection: string
  microWins: string[]
  spark?: CuratedSpark | null
  sparks?: CuratedSpark[]
  closingNote: string
}

export interface WeeklyReviewResult {
  kind: 'weekly'
  periodKey: string // e.g. 2026-12-14_2026-12-20
  periodLabel: string
  generatedAt: string
  themeTitle: string
  narrative: string
  energyChargers: string[]
  gentleRelease: string[]
  nextWeekExperiment: string
  closingQuote: string
  sparks: CuratedSpark[]
}

export interface MonthlyReviewResult {
  kind: 'monthly'
  periodKey: string // e.g. 2026-12
  periodLabel: string
  generatedAt: string
  monthTheme: string
  letterMarkdown: string
  highLowContrast: string
  keepForward: string[]
  leaveBehind: string[]
  closingQuote: string
  sparks: CuratedSpark[]
}

export interface AIReviewResult {
  summary: string
  patterns: string[]
  encouragement: string
  rawText: string
}

export interface AITestResult {
  ok: boolean
  message: string
  latencyMs?: number
}

export interface AIParsedTraceDraft {
  startMin: number
  endMin: number
  title: string
  categoryId: string
  subCategoryId?: string | null
  note?: string
}

export interface AIPlanMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface AIPlanRequest {
  date: string
  instruction: string
  history: AIPlanMessage[]
  recentDays: DayRecord[]
  existingDay: DayRecord
  nowMin?: number | null
  target: 'plan' | 'actual'
}

export interface AIPlanResponse {
  reply: string
  blocks: AIParsedTraceDraft[]
  replaceUncompleted: boolean
}

export interface DaymarkAPI {
  // Bootstrap & Vault
  getBootstrap: () => Promise<AppBootstrap>
  selectVaultFolder: () => Promise<string | null>
  initializeVault: (vaultPath: string, seedSample: boolean) => Promise<AppBootstrap>
  openVaultInExplorer: () => Promise<void>

  // Day Records
  loadDay: (date: string) => Promise<DayRecord>
  loadDaysRange: (startDate: string, endDate: string) => Promise<DayRecord[]>
  loadYearDays: (year: number) => Promise<DayRecord[]>
  saveDay: (day: DayRecord) => Promise<DayRecord>
  listDates: () => Promise<string[]>

  // Quick Trace Stream submission
  submitQuickTrace: (
    input: string,
    fallbackCategoryId?: string,
    subCategoryId?: string | null
  ) => Promise<DayRecord>
  stopOngoingTrace: (offsetMinutes?: number) => Promise<DayRecord>

  // Config, Anchors, Horizons & ICS
  saveCategories: (categories: Category[]) => Promise<Category[]>
  saveSettings: (settings: AppSettings) => Promise<AppSettings>
  saveAnchors: (anchors: DailyAnchor[]) => Promise<DailyAnchor[]>
  saveGoals: (goals: HorizonGoal[]) => Promise<HorizonGoal[]>
  importIcsCalendar: () => Promise<{ count: number; fileName: string } | null>
  clearIcsCalendar: () => Promise<void>
  loadCalendarEvents: (startDate: string, endDate: string) => Promise<CalendarOverlayEvent[]>

  // Media attachments & Gallery
  pickAndAttachMedia: (date: string, traceId: string) => Promise<MediaAttachment[]>
  savePastedImage: (
    date: string,
    traceId: string,
    dataUrl: string,
    ext?: string
  ) => Promise<MediaAttachment>
  deleteAttachment: (relPath: string) => Promise<void>
  listAllMedia: () => Promise<MediaGalleryItem[]>

  // Search & Export
  searchVault: (query: string) => Promise<SearchHit[]>
  exportArchive: (req: ExportRequest) => Promise<ExportResult>

  // Opt-in AI Review & DeepSeek tools
  generateAIReflection: (days: DayRecord[], rangeLabel: string) => Promise<AIReviewResult>
  generateDailyReviewAI: (day: DayRecord) => Promise<DailyReviewResult>
  loadSavedDailyReview: (date: string) => Promise<DailyReviewResult | null>
  generateWeeklyReviewAI: (
    days: DayRecord[],
    periodKey: string,
    periodLabel: string
  ) => Promise<WeeklyReviewResult>
  generateMonthlyReviewAI: (
    days: DayRecord[],
    periodKey: string,
    periodLabel: string
  ) => Promise<MonthlyReviewResult>
  loadSavedWeeklyReview: (periodKey: string) => Promise<WeeklyReviewResult | null>
  loadSavedMonthlyReview: (periodKey: string) => Promise<MonthlyReviewResult | null>
  listSavedWeeklyReviews: () => Promise<WeeklyReviewResult[]>
  listSavedMonthlyReviews: () => Promise<MonthlyReviewResult[]>
  listJournalDays: () => Promise<DayRecord[]>
  generateMonthlyLetterAI: (days: DayRecord[], monthLabel: string) => Promise<string>
  planMyDayAI: (
    date: string,
    intentions: string,
    recentDays: DayRecord[],
    existingDay: DayRecord
  ) => Promise<AIParsedTraceDraft[]>
  refineDayPlanAI: (req: AIPlanRequest) => Promise<AIPlanResponse>
  askArchiveAI: (days: DayRecord[], rangeLabel: string, question: string) => Promise<string>
  parseNaturalLogAI: (text: string, date: string) => Promise<AIParsedTraceDraft[]>
  generateHeadlineAI: (day: DayRecord) => Promise<string>
  testAIConnection: (config: AIReviewConfig) => Promise<AITestResult>

  // Window & System
  windowMinimize: () => Promise<void>
  windowToggleMaximize: () => Promise<void>
  windowClose: () => Promise<void>
  hideQuickTrace: () => Promise<void>
  openQuickTrace: () => Promise<void>
  onVaultChanged: (listener: (payload: VaultChangePayload) => void) => () => void
  onSystemResume: (listener: () => void) => () => void
}
