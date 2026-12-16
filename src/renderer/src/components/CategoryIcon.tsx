import {
  BookOpen,
  Briefcase,
  Code2,
  Coffee,
  Compass,
  Heart,
  Leaf,
  Moon,
  Music,
  PenTool,
  Sparkles,
  Sun
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const ICON_MAP: Record<string, LucideIcon> = {
  Compass,
  PenTool,
  BookOpen,
  Sun,
  Heart,
  Coffee,
  Sparkles,
  Leaf,
  Code2,
  Music,
  Briefcase,
  Moon
}

export function CategoryIcon({
  name,
  size = 14,
  className = '',
  style
}: {
  name: string
  size?: number
  className?: string
  style?: React.CSSProperties
}) {
  const Icon = ICON_MAP[name] || Compass
  return <Icon size={size} strokeWidth={1.7} className={className} style={style} />
}

export function DaymarkEmblem({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="11.5" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.88" />
      <line x1="16" y1="3" x2="16" y2="29" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.32" />
      <circle cx="16" cy="11.2" r="3.2" fill="var(--accent-meridian)" />
      <circle cx="16" cy="16" r="1.2" fill="currentColor" />
    </svg>
  )
}
