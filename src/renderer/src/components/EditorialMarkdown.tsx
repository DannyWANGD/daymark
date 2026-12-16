import React from 'react'

function renderInline(text: string): React.ReactNode[] {
  // Parse [link](https://...), **bold**, *italic*, and `code/time` inline tokens cleanly
  const tokens: React.ReactNode[] = []
  const regex = /(\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index))
    }
    const raw = match[0]
    const linkMatch = raw.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/)
    if (linkMatch) {
      tokens.push(
        <a
          key={match.index}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-4 decoration-[var(--accent-meridian)]/60 hover:decoration-[var(--accent-meridian)] text-[var(--ink-primary)] transition-colors"
        >
          {linkMatch[1]}
        </a>
      )
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={match.index} className="font-semibold text-[var(--ink-primary)]">
          {raw.slice(2, -2)}
        </strong>
      )
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={match.index}
          className="font-mono-horology text-[0.88em] px-1.5 py-0.5 rounded-md border"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-primary)'
          }}
        >
          {raw.slice(1, -1)}
        </code>
      )
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(
        <em key={match.index} className="font-italic-editorial text-[1.06em] text-[var(--ink-primary)]">
          {raw.slice(1, -1)}
        </em>
      )
    }
    lastIndex = match.index + raw.length
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex))
  }
  return tokens
}

export function EditorialMarkdown({
  content,
  className = ''
}: {
  content: string
  className?: string
}) {
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const blocks: React.ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i].trim()
    if (!line) {
      i++
      continue
    }

    // Headings (#, ##, ###)
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/)
    if (headingMatch) {
      const level = headingMatch[1].length
      blocks.push(
        <h3
          key={`h-${i}`}
          className={`font-serif-editorial text-[var(--ink-primary)] ${
            level === 1 ? 'text-[22px] pt-2' : level === 2 ? 'text-[19px] pt-1.5' : 'text-[16px] pt-1'
          }`}
        >
          {renderInline(headingMatch[2])}
        </h3>
      )
      i++
      continue
    }

    // Blockquote (> ...)
    if (line.startsWith('>')) {
      const quoteLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''))
        i++
      }
      blocks.push(
        <blockquote
          key={`q-${i}`}
          className="pl-4 py-1 border-l-2 font-italic-editorial text-[17.5px] leading-relaxed text-[var(--ink-primary)]"
          style={{ borderColor: 'var(--accent-meridian)' }}
        >
          {renderInline(quoteLines.join(' '))}
        </blockquote>
      )
      continue
    }

    // Unordered list (-, *, •)
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''))
        i++
      }
      blocks.push(
        <ul key={`ul-${i}`} className="space-y-2">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-[13.5px] leading-[1.75] text-[var(--ink-secondary)]">
              <span
                className="w-1.5 h-1.5 rounded-full mt-[10px] shrink-0"
                style={{ backgroundColor: 'var(--accent-meridian)' }}
              />
              <span className="flex-1">{renderInline(item)}</span>
            </li>
          ))}
        </ul>
      )
      continue
    }

    // Ordered list (1. ...)
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''))
        i++
      }
      blocks.push(
        <ol key={`ol-${i}`} className="space-y-2">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-[13.5px] leading-[1.75] text-[var(--ink-secondary)]">
              <span className="font-mono-horology text-[11px] mt-[4px] shrink-0 text-[var(--accent-meridian)]">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span className="flex-1">{renderInline(item)}</span>
            </li>
          ))}
        </ol>
      )
      continue
    }

    // Standard paragraph (join consecutive plain lines)
    const paraLines: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3}\s+|>|[-*•]\s+|\d+\.\s+)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim())
      i++
    }
    blocks.push(
      <p key={`p-${i}`} className="text-[14px] leading-[1.8] text-[var(--ink-primary)]/90">
        {renderInline(paraLines.join(' '))}
      </p>
    )
  }

  return <div className={`space-y-3.5 selectable ${className}`}>{blocks}</div>
}
