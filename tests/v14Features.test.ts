import { mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_ANCHORS, DEFAULT_CATEGORIES, DEFAULT_GOALS } from '@shared/defaults'
import { VaultService } from '../src/main/vaultService'

describe('v1.4 Features — Curated Research & Life Taxonomy, Horizons Alignment & Vault Index Cache', () => {
  let tempDir: string
  let vault: VaultService

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'daymark-v14-'))
    vault = new VaultService(tempDir)
    await vault.ensureVaultStructure()
  })

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true })
  })

  it('aligns every curated Horizon & Anchor cleanly to existing Research & Life sub-categories', () => {
    const catIds = new Set(DEFAULT_CATEGORIES.map((c) => c.id))
    const subIds = new Set(DEFAULT_CATEGORIES.flatMap((c) => c.subCategories.map((s) => s.id)))

    // Backwards-compatible parent IDs preserved
    expect([...catIds]).toEqual(['craft', 'mind', 'vitality', 'connection', 'leisure', 'life'])

    expect(DEFAULT_GOALS.length).toBeGreaterThanOrEqual(5)
    for (const goal of DEFAULT_GOALS) {
      for (const cid of goal.categoryIds) {
        expect(catIds.has(cid)).toBe(true)
      }
      expect(goal.subCategoryIds && goal.subCategoryIds.length > 0).toBe(true)
      for (const sid of goal.subCategoryIds || []) {
        expect(subIds.has(sid)).toBe(true)
      }
    }

    for (const anc of DEFAULT_ANCHORS) {
      expect(catIds.has(anc.categoryId)).toBe(true)
      if (anc.subCategoryId) {
        expect(subIds.has(anc.subCategoryId)).toBe(true)
      }
    }
  })

  it('serves cached DayRecords safely without mutation leaks and refreshes cleanly after scoped invalidation', async () => {
    await vault.saveDay({
      schemaVersion: 1,
      date: '2026-12-17',
      headline: 'Initial headline',
      reflection: 'Calm morning.',
      updatedAt: '',
      traces: []
    })

    const first = await vault.loadDay('2026-12-17')
    expect(first.headline).toBe('Initial headline')

    // Mutate returned copy — internal cache must remain unpolluted
    first.headline = 'Mutated in caller'
    const second = await vault.loadDay('2026-12-17')
    expect(second.headline).toBe('Initial headline')

    // Simulate external file edit on disk (e.g. MCP agent or editor)
    const diskFile = join(tempDir, 'days', '2026', '12', '2026-12-17.json')
    await writeFile(
      diskFile,
      JSON.stringify({
        schemaVersion: 1,
        date: '2026-12-17',
        headline: 'Updated externally on disk',
        reflection: 'Synced cleanly.',
        updatedAt: new Date().toISOString(),
        traces: [],
        plans: []
      }),
      'utf8'
    )

    // Before invalidation, cache serves fast in-memory copy
    expect((await vault.loadDay('2026-12-17')).headline).toBe('Initial headline')

    // Scoped invalidation refreshes only the changed date
    vault.invalidateCache('day', '2026-12-17')
    expect((await vault.loadDay('2026-12-17')).headline).toBe('Updated externally on disk')
  })
})
