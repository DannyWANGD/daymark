export function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0')
}

export function toDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0)
}

export function addDays(dateKey: string, delta: number): string {
  const d = parseDateKey(dateKey)
  d.setDate(d.getDate() + delta)
  return toDateKey(d)
}

export function formatEditorialDate(dateKey: string): string {
  const d = parseDateKey(dateKey)
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  })
}

export function formatShortDate(dateKey: string): string {
  const d = parseDateKey(dateKey)
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric'
  })
}

export function formatWeekdayShort(dateKey: string): string {
  const d = parseDateKey(dateKey)
  return d.toLocaleDateString('en-US', { weekday: 'short' })
}

export function getNowMinutes(now: Date = new Date()): number {
  return now.getHours() * 60 + now.getMinutes()
}

export function clampMinute(min: number, max = 1440): number {
  return Math.max(0, Math.min(max, Math.round(min)))
}

export function snapMinute(min: number, step = 15): number {
  return clampMinute(Math.round(min / step) * step)
}

export function formatMin(min: number): string {
  const clamped = clampMinute(min, 1440)
  if (clamped === 1440) return '24:00'
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${pad2(h)}:${pad2(m)}`
}

export function parseTimeStr(str: string): number | null {
  const match = str.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  if (h === 24 && m === 0) return 1440
  if (h < 0 || h > 23 || m < 0 || m > 59) return null
  return h * 60 + m
}

export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes))
  const h = Math.floor(safe / 60)
  const m = safe % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

export function getEffectiveEndMin(
  trace: { startMin: number; endMin: number; isOngoing?: boolean },
  isToday: boolean,
  nowMin: number = getNowMinutes()
): number {
  if (trace.isOngoing && isToday) {
    return clampMinute(Math.max(trace.startMin + 10, nowMin), 1440)
  }
  return clampMinute(Math.max(trace.startMin + 5, trace.endMin), 1440)
}

export function getWeekDates(anchorDateKey: string): string[] {
  const d = parseDateKey(anchorDateKey)
  const day = d.getDay() // 0 = Sun
  const mondayOffset = day === 0 ? -6 : 1 - day
  const monday = addDays(anchorDateKey, mondayOffset)
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

export function getYearDateKeys(year: number): string[] {
  const keys: string[] = []
  const d = new Date(year, 0, 1, 12, 0, 0, 0)
  while (d.getFullYear() === year) {
    keys.push(toDateKey(d))
    d.setDate(d.getDate() + 1)
  }
  return keys
}

export function createId(prefix = 'tr'): string {
  const rand = Math.random().toString(36).slice(2, 8)
  const ts = Date.now().toString(36).slice(-4)
  return `${prefix}_${ts}${rand}`
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return `rgba(128,128,128,${alpha})`
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}
