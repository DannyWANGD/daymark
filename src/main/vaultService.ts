import { promises as fs } from 'fs'
import { basename, extname, join, normalize, relative, resolve } from 'path'
import { DEFAULT_ANCHORS, DEFAULT_CATEGORIES, DEFAULT_GOALS, DEFAULT_SETTINGS } from '@shared/defaults'
import { exportDaysToCsv, exportDaysToMarkdown } from '@shared/exporter'
import { parseIcsCalendar } from '@shared/icsParser'
import { exportDaysToMonographHtml } from '@shared/monographExporter'
import { generateSampleArchive } from '@shared/sampleSeed'
import { createId, toDateKey } from '@shared/time'
import type {
  AppSettings,
  CalendarOverlayEvent,
  Category,
  DailyAnchor,
  DailyReviewResult,
  DayRecord,
  ExportRequest,
  ExportResult,
  HorizonGoal,
  MediaAttachment,
  MediaGalleryItem,
  MonthlyReviewResult,
  SearchHit,
  VaultChangeScope,
  WeeklyReviewResult
} from '@shared/types'

export class VaultService {
  private vaultPath: string
  // In-memory index caches for instant multi-year reads (invalidated on writes & fs.watch)
  private dayCache = new Map<string, DayRecord>()
  private datesCache: string[] | null = null
  private categoriesCache: Category[] | null = null
  private settingsCache: AppSettings | null = null
  private anchorsCache: DailyAnchor[] | null = null
  private goalsCache: HorizonGoal[] | null = null
  private calendarEventsCache: CalendarOverlayEvent[] | null = null
  private dailyReviewCache = new Map<string, DailyReviewResult | null>()
  private weeklyReviewsCache: WeeklyReviewResult[] | null = null
  private monthlyReviewsCache: MonthlyReviewResult[] | null = null

  constructor(vaultPath: string) {
    this.vaultPath = resolve(vaultPath)
  }

  /**
   * Selectively invalidates in-memory index caches when external processes edit Vault files.
   */
  invalidateCache(scope: VaultChangeScope = 'all', date?: string): void {
    if (scope === 'all' || scope === 'day') {
      if (date) {
        this.dayCache.delete(date)
      } else {
        this.dayCache.clear()
      }
      this.datesCache = null
    }
    if (scope === 'all' || scope === 'config') {
      this.categoriesCache = null
      this.settingsCache = null
      this.anchorsCache = null
      this.goalsCache = null
      this.calendarEventsCache = null
    }
    if (scope === 'all' || scope === 'review') {
      if (date) {
        this.dailyReviewCache.delete(date)
      } else {
        this.dailyReviewCache.clear()
      }
      this.weeklyReviewsCache = null
      this.monthlyReviewsCache = null
    }
  }

  getVaultPath(): string {
    return this.vaultPath
  }

  private get configDir(): string {
    return join(this.vaultPath, 'config')
  }

  private get daysDir(): string {
    return join(this.vaultPath, 'days')
  }

  private get mediaDir(): string {
    return join(this.vaultPath, 'media')
  }

  private get exportsDir(): string {
    return join(this.vaultPath, 'exports')
  }

  private get reviewsDir(): string {
    return join(this.vaultPath, 'reviews')
  }

  async ensureVaultStructure(): Promise<void> {
    await fs.mkdir(this.configDir, { recursive: true })
    await fs.mkdir(this.daysDir, { recursive: true })
    await fs.mkdir(this.mediaDir, { recursive: true })
    await fs.mkdir(this.exportsDir, { recursive: true })
    await fs.mkdir(this.reviewsDir, { recursive: true })

    const catFile = join(this.configDir, 'categories.json')
    const setFile = join(this.configDir, 'settings.json')
    const ancFile = join(this.configDir, 'anchors.json')
    const goalFile = join(this.configDir, 'goals.json')

    try {
      await fs.access(catFile)
    } catch {
      await this.writeJsonAtomic(catFile, DEFAULT_CATEGORIES)
    }

    try {
      await fs.access(setFile)
    } catch {
      await this.writeJsonAtomic(setFile, DEFAULT_SETTINGS)
    }

    try {
      await fs.access(ancFile)
    } catch {
      await this.writeJsonAtomic(ancFile, DEFAULT_ANCHORS)
    }

    try {
      await fs.access(goalFile)
    } catch {
      await this.writeJsonAtomic(goalFile, DEFAULT_GOALS)
    }
  }

  async writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
    const dir = resolve(filePath, '..')
    await fs.mkdir(dir, { recursive: true })
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`
    const payload = JSON.stringify(data, null, 2) + '\n'
    await fs.writeFile(tmpPath, payload, 'utf8')
    await fs.rename(tmpPath, filePath)
  }

  private dayFilePath(date: string): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error(`Invalid date key: ${date}`)
    }
    const [year, month] = date.split('-')
    return join(this.daysDir, year, month, `${date}.json`)
  }

  async loadCategories(): Promise<Category[]> {
    if (this.categoriesCache) return structuredClone(this.categoriesCache)
    const file = join(this.configDir, 'categories.json')
    try {
      const raw = await fs.readFile(file, 'utf8')
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) {
        this.categoriesCache = parsed as Category[]
        return structuredClone(this.categoriesCache)
      }
      return structuredClone(DEFAULT_CATEGORIES)
    } catch {
      return structuredClone(DEFAULT_CATEGORIES)
    }
  }

  async saveCategories(categories: Category[]): Promise<Category[]> {
    await this.ensureVaultStructure()
    await this.writeJsonAtomic(join(this.configDir, 'categories.json'), categories)
    this.categoriesCache = structuredClone(categories)
    return categories
  }

  async loadSettings(): Promise<AppSettings> {
    if (this.settingsCache) return structuredClone(this.settingsCache)
    const file = join(this.configDir, 'settings.json')
    try {
      const raw = await fs.readFile(file, 'utf8')
      const parsed = JSON.parse(raw) as Partial<AppSettings>
      const merged: AppSettings = {
        ...DEFAULT_SETTINGS,
        ...parsed,
        // v1.5+: Plan track defaults to ON for both fresh & migrated vaults unless explicitly toggled off
        showPlanTrack:
          parsed.planTrackInitialized === true ? Boolean(parsed.showPlanTrack) : true,
        todayColumns: 1,
        ai: {
          ...DEFAULT_SETTINGS.ai,
          ...(parsed.ai || {})
        }
      }
      this.settingsCache = merged
      return structuredClone(merged)
    } catch {
      return structuredClone(DEFAULT_SETTINGS)
    }
  }

  async saveSettings(settings: AppSettings): Promise<AppSettings> {
    await this.ensureVaultStructure()
    await this.writeJsonAtomic(join(this.configDir, 'settings.json'), settings)
    this.settingsCache = structuredClone(settings)
    return settings
  }

  async loadAnchors(): Promise<DailyAnchor[]> {
    if (this.anchorsCache) return structuredClone(this.anchorsCache)
    const file = join(this.configDir, 'anchors.json')
    try {
      const raw = await fs.readFile(file, 'utf8')
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        this.anchorsCache = parsed as DailyAnchor[]
        return structuredClone(this.anchorsCache)
      }
      return structuredClone(DEFAULT_ANCHORS)
    } catch {
      return structuredClone(DEFAULT_ANCHORS)
    }
  }

  async saveAnchors(anchors: DailyAnchor[]): Promise<DailyAnchor[]> {
    await this.ensureVaultStructure()
    await this.writeJsonAtomic(join(this.configDir, 'anchors.json'), anchors)
    this.anchorsCache = structuredClone(anchors)
    return anchors
  }

  async loadGoals(): Promise<HorizonGoal[]> {
    if (this.goalsCache) return structuredClone(this.goalsCache)
    const file = join(this.configDir, 'goals.json')
    try {
      const raw = await fs.readFile(file, 'utf8')
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        this.goalsCache = parsed as HorizonGoal[]
        return structuredClone(this.goalsCache)
      }
      return structuredClone(DEFAULT_GOALS)
    } catch {
      return structuredClone(DEFAULT_GOALS)
    }
  }

  async saveGoals(goals: HorizonGoal[]): Promise<HorizonGoal[]> {
    await this.ensureVaultStructure()
    await this.writeJsonAtomic(join(this.configDir, 'goals.json'), goals)
    this.goalsCache = structuredClone(goals)
    return goals
  }

  private get icsFilePath(): string {
    return join(this.configDir, 'calendar.ics')
  }

  async hasCalendarIcs(): Promise<boolean> {
    try {
      await fs.access(this.icsFilePath)
      return true
    } catch {
      return false
    }
  }

  async importIcsFile(sourcePath: string): Promise<{ count: number; fileName: string }> {
    await this.ensureVaultStructure()
    const raw = await fs.readFile(sourcePath, 'utf8')
    const events = parseIcsCalendar(raw)
    await fs.writeFile(this.icsFilePath, raw, 'utf8')
    this.calendarEventsCache = events
    return { count: events.length, fileName: basename(sourcePath) }
  }

  async clearIcsCalendar(): Promise<void> {
    this.calendarEventsCache = null
    try {
      await fs.unlink(this.icsFilePath)
    } catch {
      // ignore
    }
  }

  async loadCalendarEvents(startDate: string, endDate: string): Promise<CalendarOverlayEvent[]> {
    try {
      if (!this.calendarEventsCache) {
        const raw = await fs.readFile(this.icsFilePath, 'utf8')
        this.calendarEventsCache = parseIcsCalendar(raw)
      }
      return this.calendarEventsCache.filter((e) => e.date >= startDate && e.date <= endDate)
    } catch {
      return []
    }
  }

  createEmptyDay(date: string): DayRecord {
    return {
      schemaVersion: 1,
      date,
      headline: '',
      reflection: '',
      updatedAt: new Date().toISOString(),
      traces: [],
      plans: []
    }
  }

  async loadDay(date: string): Promise<DayRecord> {
    const cached = this.dayCache.get(date)
    if (cached) return structuredClone(cached)

    const file = this.dayFilePath(date)
    try {
      const raw = await fs.readFile(file, 'utf8')
      const parsed = JSON.parse(raw) as Partial<DayRecord>
      const record: DayRecord = {
        schemaVersion: 1,
        date,
        headline: typeof parsed.headline === 'string' ? parsed.headline : '',
        reflection: typeof parsed.reflection === 'string' ? parsed.reflection : '',
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        traces: Array.isArray(parsed.traces)
          ? parsed.traces
              .map((t) => ({
                ...t,
                attachments: Array.isArray(t.attachments) ? t.attachments : []
              }))
              .sort((a, b) => a.startMin - b.startMin)
          : [],
        plans: Array.isArray(parsed.plans)
          ? [...parsed.plans].sort((a, b) => a.startMin - b.startMin)
          : []
      }
      this.dayCache.set(date, structuredClone(record))
      return record
    } catch {
      return this.createEmptyDay(date)
    }
  }

  async saveDay(day: DayRecord): Promise<DayRecord> {
    const cleaned: DayRecord = {
      schemaVersion: 1,
      date: day.date,
      headline: day.headline ?? '',
      reflection: day.reflection ?? '',
      updatedAt: new Date().toISOString(),
      traces: [...day.traces]
        .map((t) => ({
          ...t,
          attachments: Array.isArray(t.attachments) ? t.attachments : []
        }))
        .sort((a, b) => a.startMin - b.startMin),
      ...(day.plans && day.plans.length > 0
        ? { plans: [...day.plans].sort((a, b) => a.startMin - b.startMin) }
        : { plans: [] })
    }
    await this.writeJsonAtomic(this.dayFilePath(cleaned.date), cleaned)
    this.dayCache.set(cleaned.date, structuredClone(cleaned))
    if (this.datesCache && !this.datesCache.includes(cleaned.date)) {
      this.datesCache = [...this.datesCache, cleaned.date].sort()
    }
    return cleaned
  }

  async listDates(): Promise<string[]> {
    if (this.datesCache) return [...this.datesCache]
    const dates: string[] = []
    let years: string[] = []
    try {
      years = await fs.readdir(this.daysDir)
    } catch {
      return []
    }

    for (const year of years) {
      if (!/^\d{4}$/.test(year)) continue
      const yearPath = join(this.daysDir, year)
      let months: string[] = []
      try {
        months = await fs.readdir(yearPath)
      } catch {
        continue
      }
      for (const month of months) {
        if (!/^\d{2}$/.test(month)) continue
        const monthPath = join(this.daysDir, year, month)
        let files: string[] = []
        try {
          files = await fs.readdir(monthPath)
        } catch {
          continue
        }
        for (const f of files) {
          const m = f.match(/^(\d{4}-\d{2}-\d{2})\.json$/)
          if (m) dates.push(m[1])
        }
      }
    }

    this.datesCache = dates.sort()
    return [...this.datesCache]
  }

  async loadDaysRange(startDate: string, endDate: string): Promise<DayRecord[]> {
    const allDates = await this.listDates()
    const matching = allDates.filter((d) => d >= startDate && d <= endDate)
    return Promise.all(matching.map((d) => this.loadDay(d)))
  }

  async loadYearDays(year: number): Promise<DayRecord[]> {
    return this.loadDaysRange(`${year}-01-01`, `${year}-12-31`)
  }

  async seedSampleArchive(todayKey: string = toDateKey()): Promise<void> {
    await this.ensureVaultStructure()
    const samples = generateSampleArchive(todayKey)
    for (const sample of samples) {
      const target = this.dayFilePath(sample.date)
      try {
        await fs.access(target)
        // Preserve existing real user day if present
      } catch {
        await this.saveDay(sample)
      }
    }
  }

  async importMediaFile(date: string, traceId: string, sourceFilePath: string): Promise<MediaAttachment> {
    const [year, month] = date.split('-')
    const targetDir = join(this.mediaDir, year, month)
    await fs.mkdir(targetDir, { recursive: true })

    const ext = extname(sourceFilePath).toLowerCase() || '.png'
    const safeBase = basename(sourceFilePath, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 24)
    const id = createId('att')
    const fileName = `${date}_${traceId}_${id}${safeBase ? `_${safeBase}` : ''}${ext}`
    const destPath = join(targetDir, fileName)
    await fs.copyFile(sourceFilePath, destPath)

    const relPath = `media/${year}/${month}/${fileName}`
    return {
      id,
      relPath,
      caption: '',
      createdAt: new Date().toISOString()
    }
  }

  async savePastedImage(
    date: string,
    traceId: string,
    dataUrl: string,
    fallbackExt = 'png'
  ): Promise<MediaAttachment> {
    const match = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/)
    if (!match) {
      throw new Error('Invalid image data URL')
    }
    const mimeSub = match[1].toLowerCase()
    const ext =
      mimeSub === 'jpeg' ? 'jpg' : mimeSub === 'webp' ? 'webp' : mimeSub === 'gif' ? 'gif' : fallbackExt
    const buffer = Buffer.from(match[2], 'base64')

    const [year, month] = date.split('-')
    const targetDir = join(this.mediaDir, year, month)
    await fs.mkdir(targetDir, { recursive: true })

    const id = createId('att')
    const fileName = `${date}_${traceId}_${id}.${ext}`
    const destPath = join(targetDir, fileName)
    await fs.writeFile(destPath, buffer)

    return {
      id,
      relPath: `media/${year}/${month}/${fileName}`,
      caption: '',
      createdAt: new Date().toISOString()
    }
  }

  resolveMediaAbsolutePath(relPath: string): string | null {
    const clean = normalize(relPath).replace(/^([/\\])+/, '')
    const abs = resolve(this.vaultPath, clean)
    const relFromMedia = relative(this.mediaDir, abs)
    if (relFromMedia.startsWith('..') || relFromMedia.includes(':')) {
      return null
    }
    return abs
  }

  async deleteAttachment(relPath: string): Promise<void> {
    const abs = this.resolveMediaAbsolutePath(relPath)
    if (!abs) return
    try {
      await fs.unlink(abs)
    } catch {
      // Ignore already-deleted files
    }
  }

  async listAllMedia(): Promise<MediaGalleryItem[]> {
    const dates = await this.listDates()
    const items: MediaGalleryItem[] = []
    for (const date of [...dates].reverse()) {
      const day = await this.loadDay(date)
      for (const trace of [...day.traces].reverse()) {
        for (const attachment of trace.attachments) {
          items.push({
            attachment,
            date: day.date,
            headline: day.headline,
            traceId: trace.id,
            traceTitle: trace.title,
            startMin: trace.startMin,
            endMin: trace.endMin,
            categoryId: trace.categoryId
          })
        }
      }
    }
    return items
  }

  async listJournalDays(): Promise<DayRecord[]> {
    const dates = await this.listDates()
    const loaded = await Promise.all([...dates].reverse().map((d) => this.loadDay(d)))
    return loaded.filter(
      (d) => d.reflection.trim().length > 0 || d.headline.trim().length > 0 || d.traces.length > 0
    )
  }

  private safeReviewKey(key: string): string {
    return key.replace(/[^a-zA-Z0-9_-]/g, '')
  }

  async saveDailyReview(review: DailyReviewResult): Promise<DailyReviewResult> {
    await this.ensureVaultStructure()
    const key = this.safeReviewKey(review.date)
    const file = join(this.reviewsDir, `daily-${key}.json`)
    await this.writeJsonAtomic(file, review)
    this.dailyReviewCache.set(key, structuredClone(review))
    return review
  }

  async loadDailyReview(date: string): Promise<DailyReviewResult | null> {
    const key = this.safeReviewKey(date)
    if (this.dailyReviewCache.has(key)) {
      const hit = this.dailyReviewCache.get(key)
      return hit ? structuredClone(hit) : null
    }
    const file = join(this.reviewsDir, `daily-${key}.json`)
    try {
      const raw = await fs.readFile(file, 'utf8')
      const parsed = JSON.parse(raw) as DailyReviewResult
      this.dailyReviewCache.set(key, structuredClone(parsed))
      return parsed
    } catch {
      this.dailyReviewCache.set(key, null)
      return null
    }
  }

  async saveWeeklyReview(review: WeeklyReviewResult): Promise<WeeklyReviewResult> {
    await this.ensureVaultStructure()
    const file = join(this.reviewsDir, `weekly-${this.safeReviewKey(review.periodKey)}.json`)
    await this.writeJsonAtomic(file, review)
    if (this.weeklyReviewsCache) {
      const filtered = this.weeklyReviewsCache.filter((w) => w.periodKey !== review.periodKey)
      this.weeklyReviewsCache = [structuredClone(review), ...filtered].sort((a, b) =>
        b.periodKey.localeCompare(a.periodKey)
      )
    }
    return review
  }

  async loadWeeklyReview(periodKey: string): Promise<WeeklyReviewResult | null> {
    if (this.weeklyReviewsCache) {
      const hit = this.weeklyReviewsCache.find((w) => w.periodKey === periodKey)
      return hit ? structuredClone(hit) : null
    }
    const file = join(this.reviewsDir, `weekly-${this.safeReviewKey(periodKey)}.json`)
    try {
      const raw = await fs.readFile(file, 'utf8')
      return JSON.parse(raw) as WeeklyReviewResult
    } catch {
      return null
    }
  }

  async listSavedWeeklyReviews(): Promise<WeeklyReviewResult[]> {
    if (this.weeklyReviewsCache) return structuredClone(this.weeklyReviewsCache)
    try {
      const files = await fs.readdir(this.reviewsDir)
      const weeklyFiles = files.filter((f) => f.startsWith('weekly-') && f.endsWith('.json')).sort().reverse()
      const out: WeeklyReviewResult[] = []
      for (const f of weeklyFiles) {
        try {
          const raw = await fs.readFile(join(this.reviewsDir, f), 'utf8')
          out.push(JSON.parse(raw) as WeeklyReviewResult)
        } catch {
          // ignore malformed
        }
      }
      this.weeklyReviewsCache = structuredClone(out)
      return out
    } catch {
      return []
    }
  }

  async saveMonthlyReview(review: MonthlyReviewResult): Promise<MonthlyReviewResult> {
    await this.ensureVaultStructure()
    const file = join(this.reviewsDir, `monthly-${this.safeReviewKey(review.periodKey)}.json`)
    await this.writeJsonAtomic(file, review)
    if (this.monthlyReviewsCache) {
      const filtered = this.monthlyReviewsCache.filter((m) => m.periodKey !== review.periodKey)
      this.monthlyReviewsCache = [structuredClone(review), ...filtered].sort((a, b) =>
        b.periodKey.localeCompare(a.periodKey)
      )
    }
    return review
  }

  async loadMonthlyReview(periodKey: string): Promise<MonthlyReviewResult | null> {
    if (this.monthlyReviewsCache) {
      const hit = this.monthlyReviewsCache.find((m) => m.periodKey === periodKey)
      return hit ? structuredClone(hit) : null
    }
    const file = join(this.reviewsDir, `monthly-${this.safeReviewKey(periodKey)}.json`)
    try {
      const raw = await fs.readFile(file, 'utf8')
      return JSON.parse(raw) as MonthlyReviewResult
    } catch {
      return null
    }
  }

  async listSavedMonthlyReviews(): Promise<MonthlyReviewResult[]> {
    if (this.monthlyReviewsCache) return structuredClone(this.monthlyReviewsCache)
    try {
      const files = await fs.readdir(this.reviewsDir)
      const monthlyFiles = files.filter((f) => f.startsWith('monthly-') && f.endsWith('.json')).sort().reverse()
      const out: MonthlyReviewResult[] = []
      for (const f of monthlyFiles) {
        try {
          const raw = await fs.readFile(join(this.reviewsDir, f), 'utf8')
          out.push(JSON.parse(raw) as MonthlyReviewResult)
        } catch {
          // ignore malformed
        }
      }
      this.monthlyReviewsCache = structuredClone(out)
      return out
    } catch {
      return []
    }
  }

  async searchVault(query: string): Promise<SearchHit[]> {
    const q = query.trim().toLowerCase()
    if (!q) return []

    const [dates, categories] = await Promise.all([this.listDates(), this.loadCategories()])
    const catMap = new Map(categories.map((c) => [c.id, c.name.toLowerCase()]))
    const hits: SearchHit[] = []

    for (const date of [...dates].reverse()) {
      const day = await this.loadDay(date)
      const headlineMatch = day.headline.toLowerCase().includes(q)
      const reflectionMatch = day.reflection.toLowerCase().includes(q)

      if (headlineMatch || reflectionMatch) {
        hits.push({
          date: day.date,
          headline: day.headline,
          snippet: headlineMatch ? day.headline : day.reflection.slice(0, 140)
        })
      }

      for (const trace of day.traces) {
        const catName = catMap.get(trace.categoryId) || ''
        if (
          trace.title.toLowerCase().includes(q) ||
          (trace.note || '').toLowerCase().includes(q) ||
          catName.includes(q)
        ) {
          hits.push({
            date: day.date,
            headline: day.headline,
            traceId: trace.id,
            traceTitle: trace.title,
            startMin: trace.startMin,
            endMin: trace.endMin,
            categoryId: trace.categoryId,
            snippet: trace.note?.trim() ? trace.note.trim().slice(0, 140) : trace.title
          })
        }
      }

      if (hits.length >= 120) break
    }

    return hits
  }

  async exportArchive(req: ExportRequest): Promise<ExportResult> {
    await this.ensureVaultStructure()
    const categories = await this.loadCategories()
    const allDates = await this.listDates()

    let selectedDates: string[] = []
    let label = 'full-archive'

    if (req.scope === 'day' && req.value) {
      selectedDates = [req.value]
      label = req.value
    } else if (req.scope === 'month' && req.value) {
      selectedDates = allDates.filter((d) => d.startsWith(req.value!))
      label = req.value
    } else if (req.scope === 'year' && req.value) {
      selectedDates = allDates.filter((d) => d.startsWith(req.value!))
      label = req.value
    } else {
      selectedDates = allDates
      label = `all-${toDateKey()}`
    }

    const days = await Promise.all(selectedDates.map((d) => this.loadDay(d)))
    const traceCount = days.reduce((acc, d) => acc + d.traces.length, 0)

    const ext = req.format === 'markdown' ? 'md' : req.format === 'csv' ? 'csv' : 'html'
    const fileName = `daymark-${label}.${ext}`
    const filePath = join(this.exportsDir, fileName)

    const content =
      req.format === 'markdown'
        ? exportDaysToMarkdown(days, categories, `Daymark Archive — ${label}`)
        : req.format === 'csv'
          ? exportDaysToCsv(days, categories)
          : exportDaysToMonographHtml(days, categories, `Daymark Monograph — ${label}`)

    const tmpPath = `${filePath}.${Date.now()}.tmp`
    await fs.writeFile(tmpPath, content, 'utf8')
    await fs.rename(tmpPath, filePath)

    return {
      filePath,
      dayCount: days.length,
      traceCount
    }
  }
}
