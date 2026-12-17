import { mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_ANCHORS, DEFAULT_CATEGORIES, DEFAULT_GOALS } from '@shared/defaults'
import { refineDayPlanWithAI } from '../src/main/aiService'
import { VaultService } from '../src/main/vaultService'

describe('v1.5 Features — Conversational AI Plan Engine & Default Plan Column Migration', () => {
  let tempDir: string
  let vault: VaultService

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'daymark-v15-'))
    vault = new VaultService(tempDir)
    await vault.ensureVaultStructure()
  })

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true })
  })

  it('refines a full day plan with exact subCategoryId bindings and sanitizes overlapping slots', async () => {
    const mockFetch = async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  reply: '已为你重新安排下午的实验、课程和傍晚散步，并保留了 20 分钟缓冲休息。',
                  replaceUncompleted: true,
                  blocks: [
                    {
                      start: '14:00',
                      end: '16:00',
                      title: 'ROS2 Navigation Lab',
                      categoryId: 'craft',
                      subCategoryId: 'craft-exp',
                      note: 'Run ablation experiment and verify nav2 costmap.'
                    },
                    {
                      start: '15:45', // intentional slight overlap to test sanitizer
                      end: '17:15',
                      title: 'Robot Motor Drive Ch 2.1',
                      categoryId: 'mind',
                      subCategoryId: 'mind-course',
                      note: 'Derive back-EMF equations and summarize notes.'
                    },
                    {
                      start: '17:30',
                      end: '18:15',
                      title: 'Sunset walk outdoors',
                      categoryId: 'vitality',
                      subCategoryId: 'vitality-move',
                      note: 'Step outside and clear mind before dinner.'
                    }
                  ]
                })
              }
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )

    const res = await refineDayPlanWithAI(
      {
        enabled: true,
        provider: 'deepseek',
        endpoint: 'https://api.deepseek.com/v1',
        model: 'deepseek-chat',
        apiKey: 'sk-test'
      },
      {
        date: '2026-12-17',
        instruction: '帮我规划今天下午 14:00-18:30 的实验、课程学习和散步',
        history: [],
        recentDays: [],
        existingDay: vault.createEmptyDay('2026-12-17'),
        nowMin: 830,
        target: 'plan'
      },
      DEFAULT_CATEGORIES,
      DEFAULT_ANCHORS,
      DEFAULT_GOALS,
      mockFetch
    )

    expect(res.replaceUncompleted).toBe(true)
    expect(res.reply).toContain('重新安排')
    expect(res.blocks).toHaveLength(3)
    expect(res.blocks[0].categoryId).toBe('craft')
    expect(res.blocks[0].subCategoryId).toBe('craft-exp')
    // Overlap must be sanitized cleanly (second block starts at >= first block end 16:00 = 960)
    expect(res.blocks[1].startMin).toBe(960)
    expect(res.blocks[1].endMin).toBe(1035)
    expect(res.blocks[1].subCategoryId).toBe('mind-course')
    expect(res.blocks[2].subCategoryId).toBe('vitality-move')
  })

  it('defaults showPlanTrack to true when migrating legacy settings without planTrackInitialized', async () => {
    const legacySettingsPath = join(tempDir, 'config', 'settings.json')
    await writeFile(
      legacySettingsPath,
      JSON.stringify({
        theme: 'obsidian',
        showPlanTrack: false,
        todayColumns: 2
      }),
      'utf8'
    )
    vault.invalidateCache('config')

    const migrated = await vault.loadSettings()
    expect(migrated.showPlanTrack).toBe(true)
    expect(migrated.todayColumns).toBe(1)
    expect(migrated.theme).toBe('obsidian')

    // Once user explicitly toggles off with planTrackInitialized: true, honor their choice
    await vault.saveSettings({
      ...migrated,
      showPlanTrack: false,
      planTrackInitialized: true
    })
    vault.invalidateCache('config')
    const afterExplicitToggle = await vault.loadSettings()
    expect(afterExplicitToggle.showPlanTrack).toBe(false)
  })
})
