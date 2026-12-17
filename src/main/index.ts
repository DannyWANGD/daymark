import { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, nativeImage, net, Notification, powerMonitor, protocol, shell, Tray } from 'electron'
import { existsSync, watch, type FSWatcher } from 'fs'
import { join } from 'path'
import { pathToFileURL } from 'url'
import { DEFAULT_ANCHORS, DEFAULT_CATEGORIES, DEFAULT_GOALS, DEFAULT_SETTINGS } from '@shared/defaults'
import { applyStreamSwitch, closeOngoingTraces, parseStreamInput } from '@shared/streamParser'
import { getNowMinutes, toDateKey } from '@shared/time'
import type {
  AppBootstrap,
  AppSettings,
  Category,
  DailyAnchor,
  DayRecord,
  ExportRequest,
  HorizonGoal,
  VaultChangePayload,
  VaultChangeScope
} from '@shared/types'
import {
  askArchiveWithAI,
  generateHeadlineWithAI,
  generateMonthlyLetterWithAI,
  parseNaturalLogWithAI,
  planMyDayWithAI,
  synthesizeAIReflection,
  synthesizeDailyReviewWithAI,
  synthesizeMonthlyReviewWithAI,
  synthesizeWeeklyReviewWithAI,
  testAIConnection
} from './aiService'
import { readVaultPointer, writeVaultPointer } from './appConfig'
import { VaultService } from './vaultService'

// Register custom local-only media protocol before app ready
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'daymark-media',
    privileges: {
      secure: true,
      standard: true,
      supportFetchAPI: true,
      corsEnabled: true
    }
  }
])

let mainWindow: BrowserWindow | null = null
let quickTraceWindow: BrowserWindow | null = null
let tray: Tray | null = null
let vaultService: VaultService | null = null
let cachedSettings: AppSettings = DEFAULT_SETTINGS
let isQuitting = false
let vaultWatchers: FSWatcher[] = []
let externalWatchTimer: ReturnType<typeof setTimeout> | null = null
let nudgeTimer: ReturnType<typeof setInterval> | null = null
let suppressExternalWatchUntil = 0

function configureNudgeScheduler(intervalMin: number): void {
  if (nudgeTimer) {
    clearInterval(nudgeTimer)
    nudgeTimer = null
  }
  if (!intervalMin || intervalMin <= 0) return
  nudgeTimer = setInterval(() => {
    if (!vaultService || !Notification.isSupported()) return
    const n = new Notification({
      title: 'Daymark · Quiet Check-in',
      body: 'What shaped the last hour? Click to mark a trace.',
      silent: true
    })
    n.on('click', () => {
      toggleQuickTraceWindow()
    })
    n.show()
  }, intervalMin * 60 * 1000)
}

function applyLoginItemSetting(launchAtLogin: boolean): void {
  if (!app.isPackaged) return
  try {
    app.setLoginItemSettings({
      openAtLogin: launchAtLogin,
      args: ['--hidden']
    })
  } catch (err) {
    console.warn('Could not update login item settings:', err)
  }
}

const electronFetch = (input: string, init?: RequestInit): Promise<Response> =>
  net.fetch(input, init)

function markInternalWrite(): void {
  suppressExternalWatchUntil = Date.now() + 700
}

function stopVaultWatchers(): void {
  for (const w of vaultWatchers) {
    try {
      w.close()
    } catch {
      // ignore
    }
  }
  vaultWatchers = []
  if (externalWatchTimer) {
    clearTimeout(externalWatchTimer)
    externalWatchTimer = null
  }
}

function startVaultWatchers(): void {
  stopVaultWatchers()
  if (!vaultService) return
  const root = vaultService.getVaultPath()
  const targets: { dir: string; scope: VaultChangeScope }[] = [
    { dir: join(root, 'days'), scope: 'day' },
    { dir: join(root, 'config'), scope: 'config' },
    { dir: join(root, 'reviews'), scope: 'review' }
  ]

  for (const { dir, scope } of targets) {
    if (!existsSync(dir)) continue
    try {
      const watcher = watch(dir, { recursive: true }, (_event, filename) => {
        if (!filename || filename.endsWith('.tmp')) return
        if (Date.now() < suppressExternalWatchUntil) return
        if (externalWatchTimer) clearTimeout(externalWatchTimer)
        const dateMatch = String(filename).match(/(\d{4}-\d{2}-\d{2})\.json$/)
        const changedDate = dateMatch ? dateMatch[1] : undefined
        externalWatchTimer = setTimeout(() => {
          vaultService?.invalidateCache(scope, changedDate)
          broadcastVaultChanged({ scope, date: changedDate })
        }, 260)
      })
      vaultWatchers.push(watcher)
    } catch (err) {
      console.warn(`Could not watch ${dir}:`, err)
    }
  }
}

function getAssetPath(fileName: string): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, 'app.asar.unpacked', 'build', fileName)
  }
  return join(app.getAppPath(), 'build', fileName)
}

function getIconPath(fileName: string): string {
  const direct = join(app.getAppPath(), 'build', fileName)
  if (existsSync(direct)) return direct
  return getAssetPath(fileName)
}

function getDefaultVaultPath(): string {
  return join(app.getPath('documents'), 'DaymarkVault')
}

let refreshTrayMenuFn: (() => void) | null = null

function broadcastVaultChanged(payload: VaultChangePayload = { scope: 'all' }): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('daymark:vault-changed', payload)
  }
  if (quickTraceWindow && !quickTraceWindow.isDestroyed()) {
    quickTraceWindow.webContents.send('daymark:vault-changed', payload)
  }
  if (payload.scope === 'all' || payload.scope === 'day') {
    refreshTrayMenuFn?.()
  }
}

function loadRendererRoute(win: BrowserWindow, hash = ''): void {
  if (process.env.ELECTRON_RENDERER_URL) {
    const url = hash ? `${process.env.ELECTRON_RENDERER_URL}#${hash}` : process.env.ELECTRON_RENDERER_URL
    void win.loadURL(url)
  } else {
    const htmlPath = join(__dirname, '../renderer/index.html')
    void win.loadFile(htmlPath, hash ? { hash } : undefined)
  }
}

function createMainWindow(): BrowserWindow {
  const bg = cachedSettings.theme === 'obsidian' ? '#1D1C1A' : '#F7F5F0'
  const win = new BrowserWindow({
    width: 1340,
    height: 860,
    minWidth: 980,
    minHeight: 660,
    frame: false,
    backgroundColor: bg,
    icon: getIconPath('icon.png'),
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  win.once('ready-to-show', () => {
    if (!process.argv.includes('--hidden')) {
      win.show()
    }
  })

  win.on('close', (e) => {
    if (!isQuitting && cachedSettings.closeToTray) {
      e.preventDefault()
      win.hide()
    }
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  loadRendererRoute(win)
  return win
}

function createQuickTraceWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 600,
    height: 272,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    hasShadow: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  win.on('blur', () => {
    if (win.isVisible()) {
      win.hide()
    }
  })

  loadRendererRoute(win, 'quick-trace')
  return win
}

function toggleQuickTraceWindow(): void {
  if (!vaultService) {
    showMainWindow()
    return
  }
  if (!quickTraceWindow || quickTraceWindow.isDestroyed()) {
    quickTraceWindow = createQuickTraceWindow()
  }
  if (quickTraceWindow.isVisible()) {
    quickTraceWindow.hide()
  } else {
    quickTraceWindow.center()
    quickTraceWindow.show()
    quickTraceWindow.focus()
    quickTraceWindow.webContents.send('daymark:vault-changed', { date: toDateKey() })
  }
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = createMainWindow()
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function registerHotkey(hotkey: string): void {
  globalShortcut.unregisterAll()
  if (!hotkey.trim()) return
  try {
    globalShortcut.register(hotkey, () => {
      toggleQuickTraceWindow()
    })
  } catch (err) {
    console.warn(`Could not register global hotkey "${hotkey}":`, err)
  }
}

function setupTray(): void {
  const iconFile = getIconPath('tray.png')
  const img = existsSync(iconFile)
    ? nativeImage.createFromPath(iconFile).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty()

  tray = new Tray(img)
  tray.setToolTip('Daymark — Quiet markers of a life in motion')
  tray.on('click', () => {
    if (mainWindow && mainWindow.isVisible()) {
      mainWindow.focus()
    } else {
      showMainWindow()
    }
  })

  const refreshTrayMenu = (): void => {
    void (async () => {
      let ongoingLabel: string | null = null
      if (vaultService) {
        try {
          const today = await vaultService.loadDay(toDateKey())
          const active = today.traces.find((t) => t.isOngoing)
          if (active) {
            const elapsed = Math.max(1, getNowMinutes() - active.startMin)
            const h = Math.floor(elapsed / 60)
            const m = elapsed % 60
            const dur = h > 0 ? `${h}h ${m}m` : `${m}m`
            ongoingLabel = `Active: ${active.title} (${dur})`
          }
        } catch {
          // ignore
        }
      }

      tray?.setToolTip(
        ongoingLabel ? `Daymark — ${ongoingLabel}` : 'Daymark — Quiet markers of a life in motion'
      )

      const template: Electron.MenuItemConstructorOptions[] = [
        ...(ongoingLabel
          ? [
              { label: ongoingLabel, enabled: false },
              {
                label: 'Finish Active Trace',
                click: async () => {
                  if (!vaultService) return
                  const todayKey = toDateKey()
                  const day = await vaultService.loadDay(todayKey)
                  const nextTraces = closeOngoingTraces(day.traces, getNowMinutes())
                  markInternalWrite()
                  await vaultService.saveDay({ ...day, traces: nextTraces })
                  broadcastVaultChanged({ scope: 'day', date: todayKey })
                }
              },
              { type: 'separator' as const }
            ]
          : []),
        { label: 'Open Daymark', click: () => showMainWindow() },
        {
          label: `Quick Trace (${cachedSettings.globalHotkey || 'Alt+Shift+Space'})`,
          click: () => toggleQuickTraceWindow()
        },
        { type: 'separator' },
        {
          label: 'Open Vault Folder',
          enabled: Boolean(vaultService),
          click: () => {
            if (vaultService) void shell.openPath(vaultService.getVaultPath())
          }
        },
        { type: 'separator' },
        {
          label: 'Quit Daymark',
          click: () => {
            isQuitting = true
            app.quit()
          }
        }
      ]
      tray?.setContextMenu(Menu.buildFromTemplate(template))
    })()
  }

  refreshTrayMenuFn = refreshTrayMenu
  refreshTrayMenu()
}

async function hydrateVaultFromPointer(): Promise<void> {
  const pointer = await readVaultPointer(app.getPath('userData'))
  if (pointer.vaultPath && existsSync(pointer.vaultPath)) {
    vaultService = new VaultService(pointer.vaultPath)
    await vaultService.ensureVaultStructure()
    cachedSettings = await vaultService.loadSettings()
    startVaultWatchers()
  } else {
    stopVaultWatchers()
    vaultService = null
    cachedSettings = DEFAULT_SETTINGS
  }
}

async function getBootstrapPayload(): Promise<AppBootstrap> {
  const defaultVaultPath = getDefaultVaultPath()
  if (!vaultService) {
    return {
      vaultPath: null,
      defaultVaultPath,
      hasExistingData: false,
      categories: DEFAULT_CATEGORIES,
      anchors: DEFAULT_ANCHORS,
      goals: DEFAULT_GOALS,
      hasCalendarIcs: false,
      settings: DEFAULT_SETTINGS,
      availableDates: []
    }
  }
  const [categories, anchors, goals, hasCalendarIcs, settings, availableDates] = await Promise.all([
    vaultService.loadCategories(),
    vaultService.loadAnchors(),
    vaultService.loadGoals(),
    vaultService.hasCalendarIcs(),
    vaultService.loadSettings(),
    vaultService.listDates()
  ])
  cachedSettings = settings
  return {
    vaultPath: vaultService.getVaultPath(),
    defaultVaultPath,
    hasExistingData: availableDates.length > 0,
    categories,
    anchors,
    goals,
    hasCalendarIcs,
    settings,
    availableDates
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('daymark:get-bootstrap', async () => getBootstrapPayload())

  ipcMain.handle('daymark:select-vault-folder', async () => {
    const win = mainWindow || BrowserWindow.getFocusedWindow()
    const opts: Electron.OpenDialogOptions = {
      title: 'Choose Daymark Local Vault Folder',
      defaultPath: vaultService?.getVaultPath() || getDefaultVaultPath(),
      properties: ['openDirectory', 'createDirectory']
    }
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    if (res.canceled || res.filePaths.length === 0) return null
    return res.filePaths[0]
  })

  ipcMain.handle('daymark:initialize-vault', async (_e, targetPath: string, seedSample: boolean) => {
    const svc = new VaultService(targetPath)
    await svc.ensureVaultStructure()
    if (seedSample) {
      await svc.seedSampleArchive()
    }
    vaultService = svc
    await writeVaultPointer(app.getPath('userData'), svc.getVaultPath())
    startVaultWatchers()
    const bootstrap = await getBootstrapPayload()
    registerHotkey(bootstrap.settings.globalHotkey)
    broadcastVaultChanged({ scope: 'all' })
    return bootstrap
  })

  ipcMain.handle('daymark:open-vault-in-explorer', async () => {
    if (vaultService) {
      await shell.openPath(vaultService.getVaultPath())
    }
  })

  ipcMain.handle('daymark:load-day', async (_e, date: string) => {
    if (!vaultService) throw new Error('Vault not initialized')
    return vaultService.loadDay(date)
  })

  ipcMain.handle('daymark:load-days-range', async (_e, startDate: string, endDate: string) => {
    if (!vaultService) throw new Error('Vault not initialized')
    return vaultService.loadDaysRange(startDate, endDate)
  })

  ipcMain.handle('daymark:load-year-days', async (_e, year: number) => {
    if (!vaultService) throw new Error('Vault not initialized')
    return vaultService.loadYearDays(year)
  })

  ipcMain.handle('daymark:save-day', async (_e, day: DayRecord) => {
    if (!vaultService) throw new Error('Vault not initialized')
    markInternalWrite()
    const saved = await vaultService.saveDay(day)
    broadcastVaultChanged({ scope: 'day', date: saved.date })
    return saved
  })

  ipcMain.handle('daymark:list-dates', async () => {
    if (!vaultService) return []
    return vaultService.listDates()
  })

  ipcMain.handle(
    'daymark:submit-quick-trace',
    async (_e, input: string, fallbackCategoryId?: string, subCategoryId?: string | null) => {
      if (!vaultService) throw new Error('Vault not initialized')
      const todayKey = toDateKey()
      const [day, categories] = await Promise.all([
        vaultService.loadDay(todayKey),
        vaultService.loadCategories()
      ])
      const nowMin = getNowMinutes()
      const parsed = parseStreamInput(input, categories, nowMin, fallbackCategoryId)
      if (!parsed.subCategoryId && subCategoryId) {
        parsed.subCategoryId = subCategoryId
      }
      const nextTraces = applyStreamSwitch(day.traces, parsed, {
        isToday: true,
        source: 'quick-trace'
      })
      markInternalWrite()
      const saved = await vaultService.saveDay({ ...day, traces: nextTraces })
      broadcastVaultChanged({ scope: 'day', date: todayKey })
      return saved
    }
  )

  ipcMain.handle('daymark:stop-ongoing-trace', async (_e, offsetMinutes = 0) => {
    if (!vaultService) throw new Error('Vault not initialized')
    const todayKey = toDateKey()
    const day = await vaultService.loadDay(todayKey)
    const endAt = Math.max(5, getNowMinutes() - Math.max(0, Number(offsetMinutes) || 0))
    const nextTraces = closeOngoingTraces(day.traces, endAt)
    markInternalWrite()
    const saved = await vaultService.saveDay({ ...day, traces: nextTraces })
    broadcastVaultChanged({ scope: 'day', date: todayKey })
    return saved
  })

  ipcMain.handle('daymark:save-categories', async (_e, categories: Category[]) => {
    if (!vaultService) throw new Error('Vault not initialized')
    markInternalWrite()
    const saved = await vaultService.saveCategories(categories)
    broadcastVaultChanged({ scope: 'config' })
    return saved
  })

  ipcMain.handle('daymark:save-settings', async (_e, settings: AppSettings) => {
    if (!vaultService) throw new Error('Vault not initialized')
    markInternalWrite()
    const saved = await vaultService.saveSettings(settings)
    cachedSettings = saved
    registerHotkey(saved.globalHotkey)
    configureNudgeScheduler(saved.nudgeIntervalMin)
    applyLoginItemSetting(saved.launchAtLogin)
    broadcastVaultChanged({ scope: 'config' })
    return saved
  })

  ipcMain.handle('daymark:save-anchors', async (_e, anchors: DailyAnchor[]) => {
    if (!vaultService) throw new Error('Vault not initialized')
    markInternalWrite()
    const saved = await vaultService.saveAnchors(anchors)
    broadcastVaultChanged({ scope: 'config' })
    return saved
  })

  ipcMain.handle('daymark:save-goals', async (_e, goals: HorizonGoal[]) => {
    if (!vaultService) throw new Error('Vault not initialized')
    markInternalWrite()
    const saved = await vaultService.saveGoals(goals)
    broadcastVaultChanged({ scope: 'config' })
    return saved
  })

  ipcMain.handle('daymark:import-ics-calendar', async () => {
    if (!vaultService) throw new Error('Vault not initialized')
    const win = mainWindow || BrowserWindow.getFocusedWindow()
    const opts: Electron.OpenDialogOptions = {
      title: 'Import Local Calendar (.ics)',
      properties: ['openFile'],
      filters: [{ name: 'iCalendar Files', extensions: ['ics'] }]
    }
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    if (res.canceled || res.filePaths.length === 0) return null
    markInternalWrite()
    const imported = await vaultService.importIcsFile(res.filePaths[0])
    broadcastVaultChanged({ scope: 'config' })
    return imported
  })

  ipcMain.handle('daymark:clear-ics-calendar', async () => {
    if (!vaultService) return
    markInternalWrite()
    await vaultService.clearIcsCalendar()
    broadcastVaultChanged({ scope: 'config' })
  })

  ipcMain.handle('daymark:load-calendar-events', async (_e, startDate: string, endDate: string) => {
    if (!vaultService) return []
    return vaultService.loadCalendarEvents(startDate, endDate)
  })

  ipcMain.handle('daymark:list-all-media', async () => {
    if (!vaultService) return []
    return vaultService.listAllMedia()
  })

  ipcMain.handle('daymark:pick-and-attach-media', async (_e, date: string, traceId: string) => {
    if (!vaultService) throw new Error('Vault not initialized')
    const win = mainWindow || BrowserWindow.getFocusedWindow()
    const opts: Electron.OpenDialogOptions = {
      title: 'Attach Photo or Screenshot to Trace',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }]
    }
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    if (res.canceled || res.filePaths.length === 0) return []
    const attachments = []
    for (const fp of res.filePaths) {
      attachments.push(await vaultService.importMediaFile(date, traceId, fp))
    }
    return attachments
  })

  ipcMain.handle(
    'daymark:save-pasted-image',
    async (_e, date: string, traceId: string, dataUrl: string, ext?: string) => {
      if (!vaultService) throw new Error('Vault not initialized')
      return vaultService.savePastedImage(date, traceId, dataUrl, ext)
    }
  )

  ipcMain.handle('daymark:delete-attachment', async (_e, relPath: string) => {
    if (!vaultService) return
    await vaultService.deleteAttachment(relPath)
  })

  ipcMain.handle('daymark:search-vault', async (_e, query: string) => {
    if (!vaultService) return []
    return vaultService.searchVault(query)
  })

  ipcMain.handle('daymark:export-archive', async (_e, req: ExportRequest) => {
    if (!vaultService) throw new Error('Vault not initialized')
    const res = await vaultService.exportArchive(req)
    if (req.format === 'monograph') {
      await shell.openPath(res.filePath)
    } else {
      shell.showItemInFolder(res.filePath)
    }
    return res
  })

  ipcMain.handle('daymark:generate-ai-reflection', async (_e, days: DayRecord[], rangeLabel: string) => {
    if (!vaultService) throw new Error('Vault not initialized')
    const [settings, categories] = await Promise.all([
      vaultService.loadSettings(),
      vaultService.loadCategories()
    ])
    return synthesizeAIReflection(settings.ai, days, categories, rangeLabel, electronFetch)
  })

  ipcMain.handle(
    'daymark:generate-weekly-review-ai',
    async (_e, days: DayRecord[], periodKey: string, periodLabel: string) => {
      if (!vaultService) throw new Error('Vault not initialized')
      const [settings, categories, goals] = await Promise.all([
        vaultService.loadSettings(),
        vaultService.loadCategories(),
        vaultService.loadGoals()
      ])
      const review = await synthesizeWeeklyReviewWithAI(
        settings.ai,
        days,
        categories,
        goals,
        periodKey,
        periodLabel,
        electronFetch
      )
      markInternalWrite()
      await vaultService.saveWeeklyReview(review)
      broadcastVaultChanged({ scope: 'review', reviewKind: 'weekly' })
      return review
    }
  )

  ipcMain.handle(
    'daymark:generate-monthly-review-ai',
    async (_e, days: DayRecord[], periodKey: string, periodLabel: string) => {
      if (!vaultService) throw new Error('Vault not initialized')
      const [settings, categories, goals] = await Promise.all([
        vaultService.loadSettings(),
        vaultService.loadCategories(),
        vaultService.loadGoals()
      ])
      const review = await synthesizeMonthlyReviewWithAI(
        settings.ai,
        days,
        categories,
        goals,
        periodKey,
        periodLabel,
        electronFetch
      )
      markInternalWrite()
      await vaultService.saveMonthlyReview(review)
      broadcastVaultChanged({ scope: 'review', reviewKind: 'monthly' })
      return review
    }
  )

  ipcMain.handle('daymark:generate-daily-review-ai', async (_e, day: DayRecord) => {
    if (!vaultService) throw new Error('Vault not initialized')
    const [settings, categories] = await Promise.all([
      vaultService.loadSettings(),
      vaultService.loadCategories()
    ])
    const review = await synthesizeDailyReviewWithAI(settings.ai, day, categories, electronFetch)
    markInternalWrite()
    await vaultService.saveDailyReview(review)
    broadcastVaultChanged({ scope: 'review', date: day.date, reviewKind: 'daily' })
    return review
  })

  ipcMain.handle('daymark:load-saved-daily-review', async (_e, date: string) => {
    if (!vaultService) return null
    return vaultService.loadDailyReview(date)
  })

  ipcMain.handle('daymark:load-saved-weekly-review', async (_e, periodKey: string) => {
    if (!vaultService) return null
    return vaultService.loadWeeklyReview(periodKey)
  })

  ipcMain.handle('daymark:load-saved-monthly-review', async (_e, periodKey: string) => {
    if (!vaultService) return null
    return vaultService.loadMonthlyReview(periodKey)
  })

  ipcMain.handle('daymark:list-saved-weekly-reviews', async () => {
    if (!vaultService) return []
    return vaultService.listSavedWeeklyReviews()
  })

  ipcMain.handle('daymark:list-saved-monthly-reviews', async () => {
    if (!vaultService) return []
    return vaultService.listSavedMonthlyReviews()
  })

  ipcMain.handle('daymark:list-journal-days', async () => {
    if (!vaultService) return []
    return vaultService.listJournalDays()
  })

  ipcMain.handle('daymark:generate-monthly-letter-ai', async (_e, days: DayRecord[], monthLabel: string) => {
    if (!vaultService) throw new Error('Vault not initialized')
    const [settings, categories, goals] = await Promise.all([
      vaultService.loadSettings(),
      vaultService.loadCategories(),
      vaultService.loadGoals()
    ])
    return generateMonthlyLetterWithAI(settings.ai, days, categories, goals, monthLabel, electronFetch)
  })

  ipcMain.handle(
    'daymark:plan-my-day-ai',
    async (_e, date: string, intentions: string, recentDays: DayRecord[], existingDay: DayRecord) => {
      if (!vaultService) throw new Error('Vault not initialized')
      const [settings, categories] = await Promise.all([
        vaultService.loadSettings(),
        vaultService.loadCategories()
      ])
      return planMyDayWithAI(
        settings.ai,
        date,
        intentions,
        recentDays,
        existingDay,
        categories,
        electronFetch
      )
    }
  )

  ipcMain.handle(
    'daymark:ask-archive-ai',
    async (_e, days: DayRecord[], rangeLabel: string, question: string) => {
      if (!vaultService) throw new Error('Vault not initialized')
      const [settings, categories] = await Promise.all([
        vaultService.loadSettings(),
        vaultService.loadCategories()
      ])
      return askArchiveWithAI(settings.ai, days, categories, rangeLabel, question, electronFetch)
    }
  )

  ipcMain.handle('daymark:parse-natural-log-ai', async (_e, text: string, date: string) => {
    if (!vaultService) throw new Error('Vault not initialized')
    const [settings, categories] = await Promise.all([
      vaultService.loadSettings(),
      vaultService.loadCategories()
    ])
    return parseNaturalLogWithAI(settings.ai, text, categories, date, electronFetch)
  })

  ipcMain.handle('daymark:generate-headline-ai', async (_e, day: DayRecord) => {
    if (!vaultService) throw new Error('Vault not initialized')
    const [settings, categories] = await Promise.all([
      vaultService.loadSettings(),
      vaultService.loadCategories()
    ])
    return generateHeadlineWithAI(settings.ai, day, categories, electronFetch)
  })

  ipcMain.handle('daymark:test-ai-connection', async (_e, config) => {
    return testAIConnection(config, electronFetch)
  })

  // Window controls
  ipcMain.handle('daymark:window-minimize', () => {
    mainWindow?.minimize()
  })
  ipcMain.handle('daymark:window-toggle-maximize', () => {
    if (!mainWindow) return
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
  })
  ipcMain.handle('daymark:window-close', () => {
    mainWindow?.close()
  })
  ipcMain.handle('daymark:hide-quick-trace', () => {
    quickTraceWindow?.hide()
  })
  ipcMain.handle('daymark:open-quick-trace', () => {
    toggleQuickTraceWindow()
  })
}

const isSmokeTest = process.argv.includes('--smoke-test')
const gotSingleLock = isSmokeTest ? true : app.requestSingleInstanceLock()
if (!gotSingleLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showMainWindow()
  })

  app.whenReady().then(async () => {
    await hydrateVaultFromPointer()

    // Secure local media handler: daymark-media://vault/media/2026/12/file.png
    protocol.handle('daymark-media', (request) => {
      if (!vaultService) {
        return new Response('Vault unavailable', { status: 404 })
      }
      const parsed = new URL(request.url)
      const relPath = decodeURIComponent(parsed.pathname).replace(/^\/+/, '')
      const absPath = vaultService.resolveMediaAbsolutePath(relPath)
      if (!absPath || !existsSync(absPath)) {
        return new Response('Not found', { status: 404 })
      }
      return net.fetch(pathToFileURL(absPath).toString())
    })

    registerIpcHandlers()
    setupTray()
    mainWindow = createMainWindow()
    quickTraceWindow = createQuickTraceWindow()
    registerHotkey(cachedSettings.globalHotkey)
    configureNudgeScheduler(cachedSettings.nudgeIntervalMin)

    powerMonitor.on('resume', () => {
      refreshTrayMenuFn?.()
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('daymark:system-resume')
      }
    })

    if (process.argv.includes('--smoke-test')) {
      let rendererErrors = 0
      mainWindow.webContents.on('console-message', (_e, level, message) => {
        if (level >= 3) {
          rendererErrors++
          console.error('[renderer-error]', message)
        }
      })
      mainWindow.webContents.once('did-finish-load', () => {
        setTimeout(async () => {
          const title = await mainWindow?.webContents.executeJavaScript('document.title')
          const hasApi = await mainWindow?.webContents.executeJavaScript('typeof window.daymark?.getBootstrap')
          const rootTextLen = await mainWindow?.webContents.executeJavaScript(
            '(document.getElementById("root")?.innerText || "").trim().length'
          )
          const loadedFonts = await mainWindow?.webContents.executeJavaScript(
            'document.fonts.ready.then(() => [...new Set([...document.fonts].filter(f => f.status === "loaded").map(f => f.family))].join(","))'
          )
          console.log(
            `SMOKE_TEST_RESULT title=${title} hasApi=${hasApi} rootTextLen=${rootTextLen} rendererErrors=${rendererErrors} loadedFonts=[${loadedFonts}]`
          )
          isQuitting = true
          app.exit(rendererErrors === 0 && hasApi === 'function' && rootTextLen > 10 ? 0 : 1)
        }, 1200)
      })
    }
  })

  app.on('before-quit', () => {
    isQuitting = true
    stopVaultWatchers()
    if (nudgeTimer) clearInterval(nudgeTimer)
    globalShortcut.unregisterAll()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !cachedSettings.closeToTray) {
      app.quit()
    }
  })
}
