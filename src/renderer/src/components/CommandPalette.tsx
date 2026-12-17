import {
  Activity,
  Anchor,
  Calendar,
  Clock,
  Columns2,
  Grid3X3,
  HelpCircle,
  Layers,
  Moon,
  Search,
  Settings,
  Sparkles,
  Target,
  Type
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { addDays, formatMin, toDateKey } from '@shared/time'
import type { SearchHit } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'

interface CommandAction {
  id: string
  label: string
  hint?: string
  icon: typeof Clock
  run: () => void
}

export function CommandPalette() {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    setActiveView,
    selectDate,
    toggleTheme,
    togglePlanTrack,
    toggleTodayColumns,
    cycleFontPreset,
    applyAnchorsToDate,
    setPlanModalOpen,
    setGuideModalOpen
  } = useDaymarkStore()

  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<SearchHit[]>([])
  const [activeIdx, setActiveIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!commandPaletteOpen) {
      setQuery('')
      setHits([])
      setActiveIdx(0)
      return
    }
    setTimeout(() => inputRef.current?.focus(), 15)
  }, [commandPaletteOpen])

  useEffect(() => {
    if (!commandPaletteOpen || !query.trim() || query.trim().length < 2) {
      setHits([])
      return
    }
    const id = setTimeout(() => {
      void window.daymark.searchVault(query.trim()).then((res) => setHits(res.slice(0, 6)))
    }, 150)
    return () => clearTimeout(id)
  }, [commandPaletteOpen, query])

  const actions = useMemo<CommandAction[]>(() => {
    const today = toDateKey()
    const base: CommandAction[] = [
      {
        id: 'go-today',
        label: 'Jump to Today',
        hint: 'T',
        icon: Clock,
        run: () => void selectDate(today, true)
      },
      {
        id: 'go-tomorrow',
        label: 'View Today & Tomorrow (Plan ahead)',
        icon: Calendar,
        run: () => void selectDate(addDays(today, 1), true)
      },
      {
        id: 'ai-plan',
        label: 'AI Plan My Day (Gentle Circadian Draft)',
        icon: Sparkles,
        run: () => {
          setActiveView('today')
          setPlanModalOpen(true)
        }
      },
      {
        id: 'apply-anchors',
        label: 'Stamp Daily Anchors onto Focused Day',
        icon: Anchor,
        run: () => void applyAnchorsToDate()
      },
      {
        id: 'toggle-plan',
        label: 'Toggle Plan vs. Actual Split Track',
        hint: 'S',
        icon: Columns2,
        run: () => void togglePlanTrack()
      },
      {
        id: 'toggle-cols',
        label: 'Switch 1-Day / 2-Day Canvas',
        icon: Columns2,
        run: () => void toggleTodayColumns()
      },
      {
        id: 'toggle-theme',
        label: 'Toggle Alabaster / Warm Dusk Theme',
        hint: 'D',
        icon: Moon,
        run: () => void toggleTheme()
      },
      {
        id: 'cycle-font',
        label: 'Cycle Typography Style',
        icon: Type,
        run: () => void cycleFontPreset()
      },
      { id: 'nav-chronicle', label: 'Open Chronicle (Week / Month 30×24 / Year Atlas)', hint: '2', icon: Grid3X3, run: () => setActiveView('chronicle') },
      { id: 'nav-review', label: 'Open Review & Reflection Studio', hint: '3', icon: Activity, run: () => setActiveView('review') },
      { id: 'nav-horizons', label: 'Open Horizons (Long-Term Goals)', hint: '4', icon: Target, run: () => setActiveView('horizons') },
      { id: 'nav-categories', label: 'Open Categories, Anchors & Export', hint: '5', icon: Layers, run: () => setActiveView('pillars') },
      { id: 'nav-settings', label: 'Open Settings', hint: '6', icon: Settings, run: () => setActiveView('settings') },
      { id: 'open-guide', label: 'Open Quick Guide & Shortcuts', hint: '?', icon: HelpCircle, run: () => setGuideModalOpen(true) }
    ]

    const q = query.trim().toLowerCase()
    if (!q) return base

    const filtered: CommandAction[] = []

    // Direct YYYY-MM-DD date jump
    if (/^\d{4}-\d{2}-\d{2}$/.test(q)) {
      filtered.push({
        id: `jump-${q}`,
        label: `Jump to date ${q}`,
        icon: Calendar,
        run: () => void selectDate(q, true)
      })
    }

    for (const a of base) {
      if (a.label.toLowerCase().includes(q)) filtered.push(a)
    }

    for (const hit of hits) {
      filtered.push({
        id: `hit-${hit.date}-${hit.traceId || 'd'}`,
        label: `${hit.date} · ${hit.traceTitle || hit.headline || 'Entry'}`,
        hint: hit.startMin !== undefined ? formatMin(hit.startMin) : undefined,
        icon: Search,
        run: () => void selectDate(hit.date, true)
      })
    }

    return filtered
  }, [query, hits])

  useEffect(() => {
    setActiveIdx(0)
  }, [actions.length])

  if (!commandPaletteOpen) return null

  const execute = (action?: CommandAction) => {
    if (!action) return
    setCommandPaletteOpen(false)
    action.run()
  }

  return (
    <div
      onClick={() => setCommandPaletteOpen(false)}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-start justify-center pt-[13vh] px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[560px] rounded-2xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)'
        }}
      >
        <div
          className="px-4 py-3.5 border-b flex items-center gap-2.5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <Search size={15} className="text-[var(--ink-tertiary)] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setCommandPaletteOpen(false)
              else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActiveIdx((i) => Math.min(actions.length - 1, i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActiveIdx((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                execute(actions[activeIdx])
              }
            }}
            placeholder="Type a command, search archive, or enter YYYY-MM-DD..."
            className="flex-1 bg-transparent text-[14px] outline-none selectable"
          />
          <span className="font-mono-horology text-[10px] text-[var(--ink-tertiary)]">ESC</span>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2 space-y-0.5">
          {actions.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--ink-tertiary)]">
              No matching commands or memories
            </div>
          ) : (
            actions.map((item, idx) => {
              const Icon = item.icon
              const active = idx === activeIdx
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => execute(item)}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-[13px] transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--bg-subtle)' : 'transparent',
                    color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                  }}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      size={14}
                      strokeWidth={1.7}
                      style={{ color: active ? 'var(--accent-meridian)' : 'currentColor' }}
                      className="shrink-0"
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.hint && (
                    <span className="font-mono-horology text-[10.5px] text-[var(--ink-tertiary)] shrink-0">
                      {item.hint}
                    </span>
                  )}
                </button>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
