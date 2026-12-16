#!/usr/bin/env node
/**
 * Daymark Local MCP Server (Model Context Protocol over stdio JSON-RPC 2.0)
 *
 * Allows any MCP-compatible AI assistant (Antigravity, Claude Desktop, Cursor)
 * to read and edit your local DaymarkVault JSON calendar cleanly. Because Daymark
 * watches `days/` and `config/` in real time, edits appear immediately in the app.
 *
 * Usage:
 *   node mcp/daymark-mcp.mjs --vault "C:\Users\<you>\Documents\DaymarkVault"
 *   (or set DAYMARK_VAULT environment variable; defaults to ~/Documents/DaymarkVault)
 */

import { promises as fs } from 'fs'
import { homedir } from 'os'
import { join, resolve } from 'path'
import readline from 'readline'

function resolveVaultPath() {
  const argIdx = process.argv.indexOf('--vault')
  if (argIdx >= 0 && process.argv[argIdx + 1]) {
    return resolve(process.argv[argIdx + 1])
  }
  if (process.env.DAYMARK_VAULT) {
    return resolve(process.env.DAYMARK_VAULT)
  }
  return join(homedir(), 'Documents', 'DaymarkVault')
}

const VAULT_PATH = resolveVaultPath()

function pad2(n) {
  return String(Math.floor(n)).padStart(2, '0')
}

function formatMin(min) {
  const c = Math.max(0, Math.min(1440, Math.round(min)))
  return c === 1440 ? '24:00' : `${pad2(Math.floor(c / 60))}:${pad2(c % 60)}`
}

function parseHHMM(str) {
  const m = String(str || '').trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h === 24 && min === 0) return 1440
  if (h < 0 || h > 23 || min < 0 || min > 59) return null
  return h * 60 + min
}

function dayFilePath(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Invalid date: ${date}`)
  const [y, mo] = date.split('-')
  return join(VAULT_PATH, 'days', y, mo, `${date}.json`)
}

async function writeJsonAtomic(filePath, data) {
  await fs.mkdir(resolve(filePath, '..'), { recursive: true })
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`
  await fs.writeFile(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8')
  await fs.rename(tmp, filePath)
}

async function loadDay(date) {
  try {
    const raw = await fs.readFile(dayFilePath(date), 'utf8')
    const parsed = JSON.parse(raw)
    return {
      schemaVersion: 1,
      date,
      headline: parsed.headline || '',
      reflection: parsed.reflection || '',
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      traces: Array.isArray(parsed.traces) ? parsed.traces : [],
      plans: Array.isArray(parsed.plans) ? parsed.plans : []
    }
  } catch {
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
}

async function loadCategories() {
  try {
    const raw = await fs.readFile(join(VAULT_PATH, 'config', 'categories.json'), 'utf8')
    return JSON.parse(raw)
  } catch {
    return []
  }
}

function makeId(prefix) {
  return `${prefix}_${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 7)}`
}

const TOOLS = [
  {
    name: 'daymark_list_categories',
    description: 'List all life categories (pillars), their IDs, colors, and energy signatures in the Daymark vault.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'daymark_get_day',
    description: 'Read a specific day record (headline, reflection, actual traces, and plan blocks) from Daymark.',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Date in YYYY-MM-DD format' }
      },
      required: ['date']
    }
  },
  {
    name: 'daymark_add_trace',
    description: 'Add an actual hourly trace block onto a Daymark day (auto-syncs live into the open Daymark window).',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'YYYY-MM-DD' },
        start: { type: 'string', description: 'Start time HH:MM (24h)' },
        end: { type: 'string', description: 'End time HH:MM (24h)' },
        title: { type: 'string', description: 'Concise title of the activity' },
        categoryId: { type: 'string', description: 'Category ID (e.g. craft, mind, vitality, connection, life, leisure)' },
        note: { type: 'string', description: 'Optional field note' }
      },
      required: ['date', 'start', 'end', 'title']
    }
  },
  {
    name: 'daymark_add_plan',
    description: 'Add a gentle planned time block to the optional Plan lane of a Daymark day.',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'YYYY-MM-DD' },
        start: { type: 'string', description: 'Start time HH:MM (24h)' },
        end: { type: 'string', description: 'End time HH:MM (24h)' },
        title: { type: 'string', description: 'Planned block title' },
        categoryId: { type: 'string', description: 'Category ID' },
        note: { type: 'string', description: 'Optional note' }
      },
      required: ['date', 'start', 'end', 'title']
    }
  },
  {
    name: 'daymark_set_headline',
    description: 'Update the Daily Headline and/or Daily Reflection (Markdown) for a specific Daymark day.',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'YYYY-MM-DD' },
        headline: { type: 'string', description: 'Optional daily headline' },
        reflection: { type: 'string', description: 'Optional Markdown daily reflection' }
      },
      required: ['date']
    }
  }
]

async function handleToolCall(name, args = {}) {
  if (name === 'daymark_list_categories') {
    return await loadCategories()
  }

  if (name === 'daymark_get_day') {
    const day = await loadDay(args.date)
    return {
      ...day,
      formattedTraces: day.traces.map((t) => ({
        id: t.id,
        range: `${formatMin(t.startMin)}-${formatMin(t.endMin)}`,
        title: t.title,
        categoryId: t.categoryId,
        note: t.note || ''
      })),
      formattedPlans: (day.plans || []).map((p) => ({
        id: p.id,
        range: `${formatMin(p.startMin)}-${formatMin(p.endMin)}`,
        title: p.title,
        categoryId: p.categoryId,
        completed: Boolean(p.completed)
      }))
    }
  }

  if (name === 'daymark_add_trace') {
    const startMin = parseHHMM(args.start)
    const endMin = parseHHMM(args.end)
    if (startMin === null || endMin === null || endMin <= startMin) {
      throw new Error('Invalid start/end HH:MM time range')
    }
    const day = await loadDay(args.date)
    const nowIso = new Date().toISOString()
    const entry = {
      id: makeId('tr'),
      startMin,
      endMin,
      isOngoing: false,
      title: String(args.title).trim(),
      categoryId: args.categoryId || 'craft',
      subCategoryId: null,
      note: args.note ? String(args.note) : '',
      energyOverride: null,
      attachments: [],
      source: 'stream',
      createdAt: nowIso,
      updatedAt: nowIso
    }
    day.traces = [...day.traces, entry].sort((a, b) => a.startMin - b.startMin)
    day.updatedAt = nowIso
    await writeJsonAtomic(dayFilePath(args.date), day)
    return { ok: true, date: args.date, trace: entry }
  }

  if (name === 'daymark_add_plan') {
    const startMin = parseHHMM(args.start)
    const endMin = parseHHMM(args.end)
    if (startMin === null || endMin === null || endMin <= startMin) {
      throw new Error('Invalid start/end HH:MM time range')
    }
    const day = await loadDay(args.date)
    const plan = {
      id: makeId('pl'),
      startMin,
      endMin,
      title: String(args.title).trim(),
      categoryId: args.categoryId || 'craft',
      note: args.note ? String(args.note) : '',
      completed: false
    }
    day.plans = [...(day.plans || []), plan].sort((a, b) => a.startMin - b.startMin)
    day.updatedAt = new Date().toISOString()
    await writeJsonAtomic(dayFilePath(args.date), day)
    return { ok: true, date: args.date, plan }
  }

  if (name === 'daymark_set_headline') {
    const day = await loadDay(args.date)
    if (typeof args.headline === 'string') day.headline = args.headline
    if (typeof args.reflection === 'string') day.reflection = args.reflection
    day.updatedAt = new Date().toISOString()
    await writeJsonAtomic(dayFilePath(args.date), day)
    return { ok: true, date: args.date, headline: day.headline, reflectionLength: day.reflection.length }
  }

  throw new Error(`Unknown tool: ${name}`)
}

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n')
}

async function handleRequest(msg) {
  const { id, method, params } = msg
  if (method === 'notifications/initialized') return

  try {
    if (method === 'initialize') {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'daymark-mcp', version: '1.1.0' }
        }
      })
      return
    }

    if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } })
      return
    }

    if (method === 'tools/call') {
      const data = await handleToolCall(params?.name, params?.arguments)
      send({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }]
        }
      })
      return
    }

    if (id !== undefined) {
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } })
    }
  } catch (err) {
    if (id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        error: { code: -32000, message: err instanceof Error ? err.message : String(err) }
      })
    }
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', (line) => {
  const trimmed = line.trim()
  if (!trimmed) return
  try {
    const parsed = JSON.parse(trimmed)
    void handleRequest(parsed)
  } catch {
    // ignore malformed lines
  }
})
