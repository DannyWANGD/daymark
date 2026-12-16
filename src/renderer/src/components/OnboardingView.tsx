import { FolderOpen, Moon, Sparkles, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { DaymarkEmblem } from './CategoryIcon'

export function OnboardingView() {
  const { defaultVaultPath, initializeVault, settings, toggleTheme } = useDaymarkStore()
  const [chosenPath, setChosenPath] = useState(defaultVaultPath)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (defaultVaultPath && !chosenPath) {
      setChosenPath(defaultVaultPath)
    }
  }, [defaultVaultPath])

  const handleBrowse = async () => {
    const selected = await window.daymark.selectVaultFolder()
    if (selected) setChosenPath(selected)
  }

  const handleStart = async (seedSample: boolean) => {
    if (!chosenPath.trim() || busy) return
    setBusy(true)
    try {
      await initializeVault(chosenPath.trim(), seedSample)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="flex-1 flex flex-col items-center justify-center p-8 relative overflow-y-auto"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top-right subtle theme toggle */}
      <button
        type="button"
        onClick={() => void toggleTheme()}
        className="absolute top-6 right-6 flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)'
        }}
      >
        {settings.theme === 'alabaster' ? <Moon size={13} /> : <Sun size={13} />}
        <span>{settings.theme === 'alabaster' ? 'Warm Dusk' : 'Alabaster'}</span>
      </button>

      <div
        className="w-full max-w-[540px] rounded-2xl border p-8 sm:p-10 space-y-7"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
          boxShadow: 'var(--shadow-subtle)'
        }}
      >
        <div className="space-y-3">
          <div className="flex items-center gap-2.5 text-[var(--ink-primary)]">
            <DaymarkEmblem size={26} />
            <span className="font-mono-horology text-[11px] uppercase tracking-[0.2em] text-[var(--ink-tertiary)]">
              Daymark · Local Archive
            </span>
          </div>
          <h1 className="font-serif-editorial text-[34px] leading-[1.12] text-[var(--ink-primary)]">
            Quiet markers of a life in motion.
          </h1>
          <p className="text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
            Every day is saved as a plain, structured JSON file inside a folder you own—zero clouds,
            zero accounts, and zero pressure. Choose where your archive will live on this machine.
          </p>
        </div>

        {/* Local Vault Folder Picker */}
        <div className="space-y-2">
          <label className="block text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)]">
            Local Vault Directory
          </label>
          <div className="flex items-center gap-2">
            <input
              value={chosenPath}
              onChange={(e) => setChosenPath(e.target.value)}
              className="flex-1 px-3 py-2.5 rounded-xl border font-mono-horology text-xs outline-none selectable"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)'
              }}
            />
            <button
              type="button"
              onClick={() => void handleBrowse()}
              className="shrink-0 flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-medium transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <FolderOpen size={14} />
              <span>Browse</span>
            </button>
          </div>
          <p className="font-mono-horology text-[11px] text-[var(--ink-tertiary)]">
            Structure: days/YYYY/MM/YYYY-MM-DD.json · media/ · exports/
          </p>
        </div>

        {/* Launch Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            disabled={busy || !chosenPath.trim()}
            onClick={() => void handleStart(false)}
            className="px-4 py-3 rounded-xl text-[13px] font-medium transition-opacity disabled:opacity-40 cursor-pointer"
            style={{
              backgroundColor: 'var(--ink-primary)',
              color: 'var(--bg-surface)'
            }}
          >
            Start Blank Archive
          </button>

          <button
            type="button"
            disabled={busy || !chosenPath.trim()}
            onClick={() => void handleStart(true)}
            className="flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl border text-[13px] font-medium transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-40 cursor-pointer"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)'
            }}
          >
            <Sparkles size={14} style={{ color: 'var(--accent-meridian)' }} />
            <span>Explore with 14-Day Sample</span>
          </button>
        </div>
      </div>
    </div>
  )
}
