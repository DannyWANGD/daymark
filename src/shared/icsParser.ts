import { clampMinute, createId, pad2 } from './time'
import type { CalendarOverlayEvent } from './types'

function unfoldIcsLines(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const rawLines = normalized.split('\n')
  const unfolded: string[] = []
  for (const line of rawLines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1)
    } else {
      unfolded.push(line)
    }
  }
  return unfolded
}

function unescapeIcsText(text: string): string {
  return text
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim()
}

function parseIcsDateTime(rawValue: string): { date: string; minutes: number; isAllDay: boolean } | null {
  const val = rawValue.trim()
  // All-day date: YYYYMMDD
  const dateOnly = val.match(/^(\d{4})(\d{2})(\d{2})$/)
  if (dateOnly) {
    return {
      date: `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}`,
      minutes: 0,
      isAllDay: true
    }
  }

  // DateTime: YYYYMMDDTHHMMSS(Z?)
  const dtMatch = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/)
  if (!dtMatch) return null

  const year = Number(dtMatch[1])
  const month = Number(dtMatch[2])
  const day = Number(dtMatch[3])
  const hour = Number(dtMatch[4])
  const min = Number(dtMatch[5])
  const isUtc = dtMatch[7] === 'Z'

  if (isUtc) {
    const d = new Date(Date.UTC(year, month - 1, day, hour, min, 0))
    return {
      date: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
      minutes: d.getHours() * 60 + d.getMinutes(),
      isAllDay: false
    }
  }

  return {
    date: `${dtMatch[1]}-${dtMatch[2]}-${dtMatch[3]}`,
    minutes: hour * 60 + min,
    isAllDay: false
  }
}

/**
 * Parses standard RFC 5545 .ics calendar data into Daymark timed overlay events.
 */
export function parseIcsCalendar(rawIcs: string): CalendarOverlayEvent[] {
  const lines = unfoldIcsLines(rawIcs)
  const events: CalendarOverlayEvent[] = []
  let inEvent = false
  let uid = ''
  let summary = ''
  let location = ''
  let dtStartRaw = ''
  let dtEndRaw = ''

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true
      uid = ''
      summary = ''
      location = ''
      dtStartRaw = ''
      dtEndRaw = ''
      continue
    }

    if (line === 'END:VEVENT' && inEvent) {
      inEvent = false
      if (!dtStartRaw) continue
      const start = parseIcsDateTime(dtStartRaw)
      if (!start || start.isAllDay) continue

      const end = dtEndRaw ? parseIcsDateTime(dtEndRaw) : null
      const endMin =
        end && end.date === start.date && end.minutes > start.minutes
          ? clampMinute(end.minutes, 1440)
          : clampMinute(start.minutes + 60, 1440)

      events.push({
        id: uid || createId('ics'),
        date: start.date,
        startMin: clampMinute(start.minutes, 1435),
        endMin: Math.max(start.minutes + 15, endMin),
        title: summary ? unescapeIcsText(summary) : 'Scheduled Event',
        location: location ? unescapeIcsText(location) : undefined
      })
      continue
    }

    if (!inEvent) continue
    const colonIdx = line.indexOf(':')
    if (colonIdx <= 0) continue

    const propHeader = line.slice(0, colonIdx).toUpperCase()
    const propName = propHeader.split(';')[0]
    const propVal = line.slice(colonIdx + 1)

    if (propName === 'UID') uid = propVal.trim()
    else if (propName === 'SUMMARY') summary = propVal
    else if (propName === 'LOCATION') location = propVal
    else if (propName === 'DTSTART') dtStartRaw = propVal
    else if (propName === 'DTEND') dtEndRaw = propVal
  }

  return events.sort((a, b) => a.date.localeCompare(b.date) || a.startMin - b.startMin)
}
