import { spawn } from 'child_process'
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { computeReviewAnalytics } from '@shared/analytics'
import { DEFAULT_CATEGORIES } from '@shared/defaults'
import { parseIcsCalendar } from '@shared/icsParser'
import { exportDaysToMonographHtml } from '@shared/monographExporter'
import { generateSampleArchive } from '@shared/sampleSeed'
import { VaultService } from '../src/main/vaultService'

describe('v1.1 Features — ICS Parser, Monograph Export, Trendline, Vault & MCP Server', () => {
  let tempDir: string
  let vault: VaultService

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'daymark-v11-'))
    vault = new VaultService(tempDir)
    await vault.ensureVaultStructure()
  })

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true })
  })

  it('parses RFC 5545 .ics schedules cleanly including folded lines', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:ev-1',
      'DTSTART:20261216T093000',
      'DTEND:20261216T110000',
      'SUMMARY:ROS2 Robotics',
      '  Lecture',
      'LOCATION:Room 402\\, Building B',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:ev-allday',
      'DTSTART;VALUE=DATE:20261216',
      'SUMMARY:All Day Holiday',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n')

    const events = parseIcsCalendar(ics)
    expect(events).toHaveLength(1)
    expect(events[0].date).toBe('2026-12-16')
    expect(events[0].startMin).toBe(570)
    expect(events[0].endMin).toBe(660)
    expect(events[0].title).toBe('ROS2 Robotics Lecture')
    expect(events[0].location).toBe('Room 402, Building B')
  })

  it('computes 7-day moving average momentum trendline and printable HTML monograph', async () => {
    const sample = generateSampleArchive('2026-12-16')
    const stats = computeReviewAnalytics(sample, DEFAULT_CATEGORIES, '2026-12-16', 720)
    expect(stats.momentumTrend).toHaveLength(14)
    expect(stats.momentumTrend[13].movingAvgTotal).toBeGreaterThan(300)

    const html = exportDaysToMonographHtml(sample, DEFAULT_CATEGORIES, 'Daymark 2026')
    expect(html).toContain('<!doctype html>')
    expect(html).toContain('<svg viewBox=')
    expect(html).toContain('Print / Save as PDF')
    expect(html).toContain('Daymark 2026')
  })

  it('persists anchors, goals, plan blocks, ICS file, and lists gallery media', async () => {
    const anchors = await vault.loadAnchors()
    const goals = await vault.loadGoals()
    expect(anchors.length).toBeGreaterThanOrEqual(3)
    expect(goals.length).toBeGreaterThanOrEqual(3)

    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const att = await vault.savePastedImage('2026-12-16', 'tr_gal', tinyPng)

    await vault.saveDay({
      schemaVersion: 1,
      date: '2026-12-16',
      headline: 'Two-day rhythm',
      reflection: '',
      updatedAt: '',
      traces: [
        {
          id: 'tr_gal',
          startMin: 540,
          endMin: 600,
          title: 'Morning walk',
          categoryId: 'vitality',
          attachments: [att],
          source: 'timeline',
          createdAt: '2026-12-16T09:00:00Z',
          updatedAt: '2026-12-16T10:00:00Z'
        }
      ],
      plans: [
        {
          id: 'pl_1',
          startMin: 840,
          endMin: 960,
          title: 'ROS2 Navigation Lab',
          categoryId: 'craft'
        }
      ]
    })

    const loaded = await vault.loadDay('2026-12-16')
    expect(loaded.plans).toHaveLength(1)
    expect(loaded.plans?.[0].title).toBe('ROS2 Navigation Lab')

    const media = await vault.listAllMedia()
    expect(media).toHaveLength(1)
    expect(media[0].traceTitle).toBe('Morning walk')

    const icsPath = join(tempDir, 'sample.ics')
    await writeFile(
      icsPath,
      'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:u1\nDTSTART:20261216T150000\nDTEND:20261216T160000\nSUMMARY:Seminar\nEND:VEVENT\nEND:VCALENDAR\n',
      'utf8'
    )
    const imported = await vault.importIcsFile(icsPath)
    expect(imported.count).toBe(1)
    const evs = await vault.loadCalendarEvents('2026-12-16', '2026-12-16')
    expect(evs[0].title).toBe('Seminar')

    const exp = await vault.exportArchive({ scope: 'day', value: '2026-12-16', format: 'monograph' })
    const exportedHtml = await readFile(exp.filePath, 'utf8')
    expect(exportedHtml).toContain('Two-day rhythm')
  })

  it('runs local stdio daymark-mcp JSON-RPC server cleanly against a vault', async () => {
    const mcpScript = resolve(process.cwd(), 'mcp', 'daymark-mcp.mjs')
    const proc = spawn(process.execPath, [mcpScript, '--vault', tempDir], {
      stdio: ['pipe', 'pipe', 'pipe']
    })

    const responses: Array<{ id?: number; result?: unknown; error?: unknown }> = []
    let buffer = ''
    proc.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8')
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''
      for (const l of lines) {
        if (l.trim()) responses.push(JSON.parse(l))
      }
    })

    const sendReq = (obj: object) => proc.stdin.write(JSON.stringify(obj) + '\n')
    sendReq({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
    sendReq({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })
    sendReq({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'daymark_add_trace',
        arguments: {
          date: '2026-12-16',
          start: '14:00',
          end: '15:30',
          title: 'MCP Scheduled Focus',
          categoryId: 'craft'
        }
      }
    })

    await new Promise<void>((res, rej) => {
      const deadline = setTimeout(() => rej(new Error('MCP timeout')), 5000)
      const poll = setInterval(() => {
        if (responses.length >= 3) {
          clearInterval(poll)
          clearTimeout(deadline)
          res()
        }
      }, 30)
    })

    proc.kill()

    expect(responses[0].id).toBe(1)
    expect(responses[1].id).toBe(2)
    expect(responses[2].error).toBeUndefined()

    const day = await vault.loadDay('2026-12-16')
    expect(day.traces).toHaveLength(1)
    expect(day.traces[0].title).toBe('MCP Scheduled Focus')
    expect(day.traces[0].startMin).toBe(840)
  })
})
