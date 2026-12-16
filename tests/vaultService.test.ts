import { mkdtemp, readFile, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { VaultService } from '../src/main/vaultService'

describe('Local VaultService (Atomic JSON, Media Security, Search & Export)', () => {
  let tempDir: string
  let vault: VaultService

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'daymark-test-'))
    vault = new VaultService(tempDir)
    await vault.ensureVaultStructure()
  })

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true })
  })

  it('initializes config files and roundtrips daily JSON sorted by startMin', async () => {
    const categories = await vault.loadCategories()
    const settings = await vault.loadSettings()
    expect(categories.length).toBeGreaterThanOrEqual(6)
    expect(settings.theme).toBe('alabaster')
    expect(settings.ai.enabled).toBe(false)

    await vault.saveDay({
      schemaVersion: 1,
      date: '2026-12-16',
      headline: 'Morning clarity',
      reflection: 'Felt grounded after a walk.',
      updatedAt: '',
      traces: [
        {
          id: 'b',
          startMin: 600,
          endMin: 660,
          title: 'Second trace',
          categoryId: 'mind',
          attachments: [],
          source: 'timeline',
          createdAt: '2026-12-16T10:00:00Z',
          updatedAt: '2026-12-16T10:00:00Z'
        },
        {
          id: 'a',
          startMin: 480,
          endMin: 540,
          title: 'First trace',
          categoryId: 'craft',
          note: 'Focused on clean local files.',
          attachments: [],
          source: 'stream',
          createdAt: '2026-12-16T08:00:00Z',
          updatedAt: '2026-12-16T08:00:00Z'
        }
      ]
    })

    const loaded = await vault.loadDay('2026-12-16')
    expect(loaded.headline).toBe('Morning clarity')
    expect(loaded.traces.map((t) => t.id)).toEqual(['a', 'b'])
    expect(await vault.listDates()).toEqual(['2026-12-16'])
  })

  it('stores pasted local images securely and blocks path traversal', async () => {
    const tinyPngDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const att = await vault.savePastedImage('2026-12-16', 'tr_demo', tinyPngDataUrl)
    expect(att.relPath).toMatch(/^media\/2026\/12\/2026-12-16_tr_demo_att_.*\.png$/)

    const abs = vault.resolveMediaAbsolutePath(att.relPath)
    expect(abs).not.toBeNull()
    const bytes = await readFile(abs!)
    expect(bytes.length).toBeGreaterThan(20)

    // Path traversal must be rejected
    expect(vault.resolveMediaAbsolutePath('../../etc/passwd')).toBeNull()
    expect(vault.resolveMediaAbsolutePath('config/settings.json')).toBeNull()
  })

  it('searches across headlines and traces and exports valid Markdown and CSV', async () => {
    await vault.seedSampleArchive('2026-12-16')
    const dates = await vault.listDates()
    expect(dates).toHaveLength(14)

    const hits = await vault.searchVault('walk')
    expect(hits.length).toBeGreaterThan(0)

    const mdRes = await vault.exportArchive({ scope: 'month', value: '2026-12', format: 'markdown' })
    expect(mdRes.dayCount).toBe(14)
    const mdText = await readFile(mdRes.filePath, 'utf8')
    expect(mdText).toContain('# Daymark Archive — 2026-12')

    const csvRes = await vault.exportArchive({ scope: 'all', format: 'csv' })
    expect(csvRes.traceCount).toBeGreaterThan(50)
    const csvText = await readFile(csvRes.filePath, 'utf8')
    expect(csvText.split('\n')[0]).toBe(
      'date,headline,start,end,duration_min,category,subcategory,title,energy,note'
    )
  })
})
