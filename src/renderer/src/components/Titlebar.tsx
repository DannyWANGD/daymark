import { Minus, Moon, Square, Sun, Type, X, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { formatDuration, getNowMinutes } from '@shared/time'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { DaymarkEmblem } from './CategoryIcon'

export function Titlebar() {
  const {
    vaultPath,
    settings,
    toggleTheme,
    cycleFontPreset,
    ongoingTrace,
    selectDate,
    selectTrace,
    stopOngoingTrace
  } = useDaymarkStore()
  const [nowMin, setNowMin] = useState(() => getNowMinutes())

  useEffect(() => {
    const timer = setInterval(() => setNowMin(getNowMinutes()), 20000)
    return () => clearInterval(timer)
  }, [])

  const ongoing = ongoingTrace?.trace
  const elapsed = ongoing ? Math.max(1, nowMin - ongoing.startMin) : 0

  return (
    <header
      className="titlebar-drag h-10 shrink-0 flex items-center justify-between px-4 border-b"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border-hairline)'
      }}
    >
      {/* Left: Brand & Live Ongoing Pulse */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 text-[var(--ink-primary)]">
          <DaymarkEmblem size={17} />
          <span className="font-serif-editorial text-[16px] leading-none font-medium">Daymark</span>
        </div>

        {ongoing && ongoingTrace && (
          <div
            className="titlebar-no-drag flex items-center gap-2 pl-2.5 pr-1.5 py-0.5 rounded-full text-xs border"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--ink-primary)'
            }}
          >
            <button
              type="button"
              onClick={() => {
                void selectDate(ongoingTrace.date, true).then(() => {
                  selectTrace(ongoing.id, ongoingTrace.date)
                })
              }}
              className="flex items-center gap-2 min-w-0 cursor-pointer hover:opacity-80 transition-opacity"
              title="Jump to active trace on Today"
            >
              <span
                className="w-1.5 h-1.5 rounded-full animate-pulse-gentle shrink-0"
                style={{ backgroundColor: 'var(--accent-meridian)' }}
              />
              <span className="truncate max-w-[220px] font-medium">{ongoing.title}</span>
              <span className="font-mono-horology text-[11px] text-[var(--ink-secondary)]">
                {formatDuration(elapsed)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void stopOngoingTrace()}
              className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium transition-colors hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              title="Complete active trace"
            >
              Finish
            </button>
          </div>
        )}
      </div>

      {/* Right: Quick Actions & Window Controls */}
      <div className="titlebar-no-drag flex items-center gap-1">
        {vaultPath && (
          <button
            type="button"
            onClick={() => void window.daymark.openQuickTrace()}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            title={`Quick Trace (${settings.globalHotkey})`}
          >
            <Zap size={12} strokeWidth={1.8} style={{ color: 'var(--accent-meridian)' }} />
            <span>Quick Trace</span>
            <span className="font-mono-horology text-[10px] opacity-60 hidden sm:inline">
              {settings.globalHotkey}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => void cycleFontPreset()}
          className="w-7 h-7 rounded-md flex items-center justify-center transition-colors text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          title="Cycle typography style (Editorial Journal / Geometric Studio / Precision Swiss)"
        >
          <Type size={13.5} strokeWidth={1.7} />
        </button>

        <button
          type="button"
          onClick={() => void toggleTheme()}
          className="w-7 h-7 rounded-md flex items-center justify-center transition-colors text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          title={`Switch to ${settings.theme === 'alabaster' ? 'Warm Dusk' : 'Alabaster'} theme (D)`}
        >
          {settings.theme === 'alabaster' ? <Moon size={13.5} strokeWidth={1.7} /> : <Sun size={13.5} strokeWidth={1.7} />}
        </button>

        <div className="w-px h-4 mx-1.5" style={{ backgroundColor: 'var(--border-hairline)' }} />

        <button
          type="button"
          onClick={() => void window.daymark.windowMinimize()}
          className="w-8 h-7 rounded-md flex items-center justify-center transition-colors text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          aria-label="Minimize"
        >
          <Minus size={13} strokeWidth={1.7} />
        </button>
        <button
          type="button"
          onClick={() => void window.daymark.windowToggleMaximize()}
          className="w-8 h-7 rounded-md flex items-center justify-center transition-colors text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          aria-label="Maximize"
        >
          <Square size={11} strokeWidth={1.7} />
        </button>
        <button
          type="button"
          onClick={() => void window.daymark.windowClose()}
          className="w-8 h-7 rounded-md flex items-center justify-center transition-colors text-[var(--ink-secondary)] hover:text-white hover:bg-[#B85D3B] cursor-pointer"
          aria-label="Close"
          title={settings.closeToTray ? 'Minimize to System Tray' : 'Close Daymark'}
        >
          <X size={13.5} strokeWidth={1.7} />
        </button>
      </div>
    </header>
  )
}
