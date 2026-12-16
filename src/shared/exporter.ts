import type { Category, DayRecord } from './types'
import { formatDuration, formatEditorialDate, formatMin } from './time'

export function exportDaysToMarkdown(
  days: DayRecord[],
  categories: Category[],
  archiveTitle = 'Daymark Archive'
): string {
  const catMap = new Map(categories.map((c) => [c.id, c]))
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))
  const lines: string[] = [
    `# ${archiveTitle}`,
    '',
    `> Exported from Daymark on ${new Date().toISOString().slice(0, 10)} · ${sorted.length} day(s)`,
    ''
  ]

  for (const day of sorted) {
    lines.push(`## ${formatEditorialDate(day.date)} (${day.date})`)
    if (day.headline.trim()) {
      lines.push(`*${day.headline.trim()}*`)
    }
    lines.push('')

    const traces = [...day.traces].sort((a, b) => a.startMin - b.startMin)
    if (traces.length === 0) {
      lines.push('_No recorded traces._')
      lines.push('')
    } else {
      for (const t of traces) {
        const cat = catMap.get(t.categoryId)
        const sub = cat?.subCategories.find((s) => s.id === t.subCategoryId)
        const catLabel = sub ? `${cat?.name} / ${sub.name}` : cat?.name || t.categoryId
        const dur = formatDuration(Math.max(0, t.endMin - t.startMin))
        const energy = t.energyOverride || cat?.energy || 'neutral'
        lines.push(
          `- \`${formatMin(t.startMin)} – ${formatMin(t.endMin)}\` (${dur}) · **${t.title}** — _${catLabel}_ · energy:${energy}`
        )
        if (t.note && t.note.trim()) {
          for (const noteLine of t.note.trim().split('\n')) {
            lines.push(`  > ${noteLine}`)
          }
        }
        if (t.attachments.length > 0) {
          for (const att of t.attachments) {
            lines.push(`  > Attachment: \`${att.relPath}\`${att.caption ? ` — ${att.caption}` : ''}`)
          }
        }
      }
      lines.push('')
    }

    if (day.reflection && day.reflection.trim()) {
      lines.push('### Reflection')
      lines.push(day.reflection.trim())
      lines.push('')
    }

    lines.push('---')
    lines.push('')
  }

  return lines.join('\n')
}

function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

export function exportDaysToCsv(days: DayRecord[], categories: Category[]): string {
  const catMap = new Map(categories.map((c) => [c.id, c]))
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))
  const header = [
    'date',
    'headline',
    'start',
    'end',
    'duration_min',
    'category',
    'subcategory',
    'title',
    'energy',
    'note'
  ].join(',')

  const rows: string[] = [header]

  for (const day of sorted) {
    const traces = [...day.traces].sort((a, b) => a.startMin - b.startMin)
    for (const t of traces) {
      const cat = catMap.get(t.categoryId)
      const sub = cat?.subCategories.find((s) => s.id === t.subCategoryId)
      const energy = t.energyOverride || cat?.energy || 'neutral'
      rows.push(
        [
          day.date,
          day.headline || '',
          formatMin(t.startMin),
          formatMin(t.endMin),
          String(Math.max(0, t.endMin - t.startMin)),
          cat?.name || t.categoryId,
          sub?.name || '',
          t.title,
          energy,
          (t.note || '').replace(/\r?\n/g, ' ')
        ]
          .map(csvEscape)
          .join(',')
      )
    }
  }

  return rows.join('\n')
}
