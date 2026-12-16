import { Activity, Clock, FolderOpen, Grid3X3, Layers, Search, Settings, Target } from 'lucide-react'
import { useDaymarkStore, type NavView } from '@renderer/store/useDaymarkStore'

const NAV_ITEMS: { id: NavView; label: string; hint: string; icon: typeof Clock }[] = [
  { id: 'today', label: 'Today', hint: '1', icon: Clock },
  { id: 'chronicle', label: 'Chronicle', hint: '2', icon: Grid3X3 },
  { id: 'review', label: 'Review', hint: '3', icon: Activity },
  { id: 'horizons', label: 'Horizons', hint: '4', icon: Target },
  { id: 'pillars', label: 'Categories', hint: '5', icon: Layers },
  { id: 'settings', label: 'Settings', hint: '6', icon: Settings }
]

export function Sidebar() {
  const { activeView, setActiveView, setCommandPaletteOpen, vaultPath, availableDates } = useDaymarkStore()

  const vaultFolderName = vaultPath ? vaultPath.split(/[\\/]/).filter(Boolean).pop() || 'Vault' : 'No Vault'

  return (
    <aside
      className="w-[206px] shrink-0 flex flex-col justify-between border-r py-4 px-3"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border-hairline)'
      }}
    >
      <div className="space-y-4">
        {/* Quiet Command Palette Trigger */}
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl border text-xs transition-colors hover:bg-[var(--bg-subtle)] text-[var(--ink-tertiary)] hover:text-[var(--ink-primary)] cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)'
          }}
        >
          <span className="flex items-center gap-2">
            <Search size={13} />
            <span>Jump or search…</span>
          </span>
          <span className="font-mono-horology text-[10px] opacity-75">Ctrl+P</span>
        </button>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = activeView === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                  boxShadow: active ? 'var(--shadow-subtle)' : 'none',
                  border: active ? '1px solid var(--border-hairline)' : '1px solid transparent',
                  fontWeight: active ? 500 : 400
                }}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    size={15}
                    strokeWidth={active ? 1.9 : 1.6}
                    style={{ color: active ? 'var(--accent-meridian)' : 'currentColor' }}
                  />
                  <span>{item.label}</span>
                </span>
                <span className="font-mono-horology text-[10px] opacity-45">{item.hint}</span>
              </button>
            )
          })}
        </nav>
      </div>

      {/* Bottom Vault & Quiet Ethos Card */}
      <div className="space-y-3">
        <div
          className="px-3 py-2.5 rounded-xl border"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)'
          }}
        >
          <p className="font-serif-editorial italic text-[15px] leading-snug text-[var(--ink-primary)]">
            “Quiet markers of a life in motion.”
          </p>
          <p className="mt-1.5 font-mono-horology text-[10px] text-[var(--ink-tertiary)]">
            {availableDates.length} {availableDates.length === 1 ? 'day' : 'days'} archived locally
          </p>
        </div>

        <button
          type="button"
          onClick={() => void window.daymark.openVaultInExplorer()}
          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer group"
          title={vaultPath || 'Open local vault folder'}
        >
          <FolderOpen
            size={14}
            strokeWidth={1.6}
            className="shrink-0 text-[var(--ink-tertiary)] group-hover:text-[var(--ink-primary)]"
          />
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)] truncate">
              {vaultFolderName}
            </div>
            <div className="text-[10px] text-[var(--ink-tertiary)]">100% Local JSON</div>
          </div>
        </button>
      </div>
    </aside>
  )
}
