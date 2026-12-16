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
  endMin: number // 1..1440 (for ongoing entries, represents last known end or startMin+15)
  isOngoing?: boolean
  title: string
  categoryId: string
  subCategoryId?: string | null
  note?: string
  energyOverride?: EnergyLevel | null
  attachments: MediaAttachment[]
  source: 'timeline' | 'stream' | 'quick-trace'
  createdAt: string
  updatedAt: string
}

export interface DayRecord {
  schemaVersion: 1
  date: string // YYYY-MM-DD
  headline: string
  reflection: string
  updatedAt: string
  traces: TraceEntry[]
}

export interface AIReviewConfig {
  enabled: boolean
  provider: AIProviderType
  endpoint: string
  model: string
  apiKey: string
}

export interface AppSettings {
  theme: ThemeMode
  fontPreset: FontPreset
  globalHotkey: string
  snapMinutes: 5 | 15 | 30
  timelineDensity: TimelineDensity
  closeToTray: boolean
  ai: AIReviewConfig
}

export interface AppBootstrap {
  vaultPath: string | null
  defaultVaultPath: string
  hasExistingData: boolean
  categories: Category[]
  settings: AppSettings
  availableDates: string[]
}

export interface ExportRequest {
  scope: 'day' | 'month' | 'year' | 'all'
  value?: string // YYYY-MM-DD | YYYY-MM | YYYY
  format: 'markdown' | 'csv'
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
  note?: string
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

  // Quick Trace Stream submission (works from both main window and floating spotlight)
  submitQuickTrace: (input: string, fallbackCategoryId?: string) => Promise<DayRecord>
  stopOngoingTrace: () => Promise<DayRecord>

  // Config
  saveCategories: (categories: Category[]) => Promise<Category[]>
  saveSettings: (settings: AppSettings) => Promise<AppSettings>

  // Media attachments
  pickAndAttachMedia: (date: string, traceId: string) => Promise<MediaAttachment[]>
  savePastedImage: (
    date: string,
    traceId: string,
    dataUrl: string,
    ext?: string
  ) => Promise<MediaAttachment>
  deleteAttachment: (relPath: string) => Promise<void>

  // Search & Export
  searchVault: (query: string) => Promise<SearchHit[]>
  exportArchive: (req: ExportRequest) => Promise<ExportResult>

  // Opt-in AI Review & DeepSeek tools
  generateAIReflection: (days: DayRecord[], rangeLabel: string) => Promise<AIReviewResult>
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
  onVaultChanged: (listener: (payload: { date?: string }) => void) => () => void
}
