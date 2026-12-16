import { computeReviewAnalytics } from './analytics'
import { formatDuration, formatEditorialDate, formatMin, getYearDateKeys } from './time'
import type { Category, DayRecord } from './types'

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Builds a self-contained, print-ready Editorial HTML Monograph (Ctrl+P -> Save as PDF)
 * featuring a crisp vector Mosaic, KPI telemetry, monthly headlines, and daily reflections.
 */
export function exportDaysToMonographHtml(
  days: DayRecord[],
  categories: Category[],
  title = 'Daymark Monograph'
): string {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))
  const catMap = new Map(categories.map((c) => [c.id, c]))
  const stats = computeReviewAnalytics(sorted, categories)

  const year = sorted[0] ? Number(sorted[0].date.slice(0, 4)) : new Date().getFullYear()
  const yearKeys = getYearDateKeys(year)
  const dayMap = new Map(sorted.map((d) => [d.date, d]))

  // Build crisp inline SVG Year Mosaic (365/366 columns x 24h)
  const svgW = 920
  const svgH = 220
  const colW = svgW / yearKeys.length
  const rects: string[] = []

  yearKeys.forEach((dk, i) => {
    const x = (i * colW).toFixed(2)
    const w = Math.max(1.2, colW - 0.3).toFixed(2)
    rects.push(`<rect x="${x}" y="0" width="${w}" height="${svgH}" fill="#EFECE4" />`)
    const rec = dayMap.get(dk)
    if (!rec) return
    for (const t of rec.traces) {
      const cat = catMap.get(t.categoryId)
      const y = ((t.startMin / 1440) * svgH).toFixed(2)
      const h = Math.max(1.2, ((Math.max(t.startMin + 10, t.endMin) - t.startMin) / 1440) * svgH).toFixed(2)
      rects.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${cat?.color || '#4F6D8A'}" />`)
    }
  })

  const breakdownHtml = stats.categoryBreakdown
    .map(
      (b) => `
      <div class="cat-row">
        <div class="cat-meta">
          <span class="dot" style="background:${b.category.color}"></span>
          <span>${escHtml(b.category.name)}</span>
          <span class="mono muted">${formatDuration(b.minutes)} (${Math.round(b.percentage)}%)</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(2, b.percentage)}%;background:${b.category.color}"></div></div>
      </div>`
    )
    .join('\n')

  const chaptersHtml = sorted
    .filter((d) => d.traces.length > 0 || d.headline.trim() || d.reflection.trim())
    .map((d) => {
      const total = d.traces.reduce((a, t) => a + Math.max(0, t.endMin - t.startMin), 0)
      const tracesHtml = d.traces
        .map((t) => {
          const cat = catMap.get(t.categoryId)
          return `<li>
            <span class="mono time">${formatMin(t.startMin)}–${formatMin(t.endMin)}</span>
            <span class="dot" style="background:${cat?.color || '#4F6D8A'}"></span>
            <span class="trace-title">${escHtml(t.title)}</span>
            <span class="muted cat-name">${escHtml(cat?.name || '')}</span>
            ${t.note?.trim() ? `<div class="note">${escHtml(t.note.trim())}</div>` : ''}
          </li>`
        })
        .join('\n')

      return `
      <article class="day-entry">
        <header>
          <div>
            <h3>${escHtml(formatEditorialDate(d.date))}</h3>
            ${d.headline.trim() ? `<p class="headline">${escHtml(d.headline.trim())}</p>` : ''}
          </div>
          <span class="mono muted">${formatDuration(total)}</span>
        </header>
        ${d.traces.length > 0 ? `<ul class="traces">${tracesHtml}</ul>` : ''}
        ${
          d.reflection.trim()
            ? `<blockquote class="reflection">${escHtml(d.reflection.trim()).replace(/\n/g, '<br/>')}</blockquote>`
            : ''
        }
      </article>`
    })
    .join('\n')

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${escHtml(title)}</title>
<style>
  @page { margin: 18mm 16mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 40px 24px 80px;
    background: #F7F5F0;
    color: #1B1A18;
    font-family: "Manrope", -apple-system, "PingFang SC", "Microsoft YaHei UI", sans-serif;
    line-height: 1.65;
  }
  .page { max-width: 920px; margin: 0 auto; }
  .cover {
    border-bottom: 1px solid #DCD7CA;
    padding-bottom: 28px;
    margin-bottom: 32px;
  }
  .kicker {
    font-family: "IBM Plex Mono", Consolas, monospace;
    font-size: 11px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #8A8478;
  }
  h1 {
    font-family: "Newsreader", Georgia, serif;
    font-weight: 400;
    font-size: 40px;
    margin: 10px 0 8px;
    letter-spacing: -0.02em;
  }
  .subtitle {
    font-family: "Newsreader", Georgia, serif;
    font-style: italic;
    font-size: 19px;
    color: #68645B;
    margin: 0;
  }
  .kpis {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 14px;
    margin: 26px 0;
  }
  .kpi {
    background: #FFFFFF;
    border: 1px solid #E3DFD5;
    border-radius: 12px;
    padding: 14px 16px;
  }
  .kpi .val {
    font-family: "IBM Plex Mono", Consolas, monospace;
    font-size: 20px;
    margin-top: 6px;
  }
  .card {
    background: #FFFFFF;
    border: 1px solid #E3DFD5;
    border-radius: 14px;
    padding: 20px;
    margin-bottom: 24px;
  }
  .card h2 {
    font-family: "Newsreader", Georgia, serif;
    font-weight: 400;
    font-size: 22px;
    margin: 0 0 14px;
  }
  .mosaic svg { width: 100%; height: auto; display: block; border-radius: 6px; }
  .cat-row { margin-bottom: 10px; }
  .cat-meta { display: flex; align-items: center; gap: 8px; font-size: 13px; margin-bottom: 4px; }
  .cat-meta .mono { margin-left: auto; font-size: 12px; }
  .bar-track { height: 7px; background: #EFECE4; border-radius: 99px; overflow: hidden; }
  .bar-fill { height: 100%; border-radius: 99px; }
  .dot { width: 8px; height: 8px; border-radius: 99px; display: inline-block; flex-shrink: 0; }
  .mono { font-family: "IBM Plex Mono", Consolas, monospace; font-variant-numeric: tabular-nums; }
  .muted { color: #787368; }
  .day-entry {
    background: #FFFFFF;
    border: 1px solid #E3DFD5;
    border-radius: 14px;
    padding: 18px 22px;
    margin-bottom: 16px;
    page-break-inside: avoid;
  }
  .day-entry header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    border-bottom: 1px solid #EFECE4;
    padding-bottom: 10px;
    margin-bottom: 12px;
  }
  .day-entry h3 {
    font-family: "Newsreader", Georgia, serif;
    font-weight: 400;
    font-size: 20px;
    margin: 0;
  }
  .headline {
    font-family: "Newsreader", Georgia, serif;
    font-style: italic;
    color: #68645B;
    margin: 4px 0 0;
    font-size: 15px;
  }
  .traces { list-style: none; padding: 0; margin: 0; }
  .traces li { padding: 4px 0; font-size: 13px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .traces .time { color: #787368; font-size: 11.5px; min-width: 84px; }
  .traces .trace-title { font-weight: 500; }
  .traces .cat-name { margin-left: auto; font-size: 11.5px; }
  .traces .note { width: 100%; padding-left: 100px; color: #68645B; font-size: 12px; }
  .reflection {
    margin: 14px 0 0;
    padding: 10px 14px;
    border-left: 2.5px solid #B85D3B;
    background: #FAF8F4;
    font-size: 13.5px;
    color: #3A3731;
  }
  .print-btn {
    position: fixed;
    top: 18px;
    right: 22px;
    background: #1B1A18;
    color: #FFFFFF;
    border: none;
    border-radius: 10px;
    padding: 9px 16px;
    font-size: 12.5px;
    cursor: pointer;
  }
  @media print {
    body { background: #FFFFFF; padding: 0; }
    .print-btn { display: none; }
  }
</style>
</head>
<body>
  <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  <main class="page">
    <section class="cover">
      <div class="kicker">Daymark · Personal Archive Monograph</div>
      <h1>${escHtml(title)}</h1>
      <p class="subtitle">Quiet markers of a life in motion — ${sorted.length} recorded days</p>
      <div class="kpis">
        <div class="kpi"><div class="kicker">Recorded</div><div class="val">${formatDuration(stats.totalMinutes)}</div></div>
        <div class="kpi"><div class="kicker">Active Days</div><div class="val">${stats.activeDays}</div></div>
        <div class="kpi"><div class="kicker">Daily Average</div><div class="val">${formatDuration(stats.averageMinutesPerActiveDay)}</div></div>
        <div class="kpi"><div class="kicker">Peak Energy</div><div class="val">${stats.peakEnergyWindow || '—'}</div></div>
      </div>
    </section>

    <section class="card mosaic">
      <h2>${year} · 365 × 24h Tapestry</h2>
      <svg viewBox="0 0 ${svgW} ${svgH}" xmlns="http://www.w3.org/2000/svg">${rects.join('')}</svg>
    </section>

    <section class="card">
      <h2>Time by Category</h2>
      ${breakdownHtml}
    </section>

    <section>
      ${chaptersHtml}
    </section>
  </main>
</body>
</html>`
}
