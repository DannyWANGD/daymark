import {
  Activity,
  Clock,
  FolderOpen,
  Grid3X3,
  HelpCircle,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Target
} from 'lucide-react'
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
  const {
    activeView,
    setActiveView,
    setCommandPaletteOpen,
    setGuideModalOpen,
    settings,
    toggleSidebarCollapsed,
    vaultPath,
    availableDates
  } = useDaymarkStore()

  const collapsed = Boolean(settings.sidebarCollapsed)
  const vaultFolderName = vaultPath ? vaultPath.split(/[\\/]/).filter(Boolean).pop() || 'Vault' : 'No Vault'

  return (
    <aside
      className={`shrink-0 flex flex-col justify-between border-r py-3.5 transition-[width] duration-200 ease-out ${
        collapsed ? 'w-[58px] px-2 items-center' : 'w-[204px] px-3'
      }`}
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border-hairline)'
      }}
    >
      <div className={`space-y-3.5 ${collapsed ? 'w-full flex flex-col items-center' : 'w-full'}`}>
        {/* Command Palette Trigger */}
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className={`flex items-center rounded-xl border text-xs transition-colors hover:bg-[var(--bg-subtle)] text-[var(--ink-tertiary)] hover:text-[var(--ink-primary)] cursor-pointer ${
            collapsed ? 'w-9 h-9 justify-center' : 'w-full justify-between px-2.5 py-2'
          }`}
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)'
          }}
          title="Jump or search… (Ctrl+P)"
        >
          <span className="flex items-center gap-2">
            <Search size={14} />
            {!collapsed && <span>Jump or search…</span>}
          </span>
          {!collapsed && <span className="font-mono-horology text-[10px] opacity-75">Ctrl+P</span>}
        </button>

        {/* Primary Navigation */}
        <nav className={`space-y-1 ${collapsed ? 'w-full flex flex-col items-center' : 'w-full'}`}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = activeView === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                title={`${item.label} (${item.hint})`}
                className={`flex items-center rounded-lg text-[13px] transition-all cursor-pointer ${
                  collapsed ? 'w-9 h-9 justify-center relative' : 'w-full justify-between px-2.5 py-2'
                }`}
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                  boxShadow: active ? 'var(--shadow-subtle)' : 'none',
                  border: active ? '1px solid var(--border-hairline)' : '1px solid transparent',
                  fontWeight: active ? 500 : 400
                }}
              >
                {collapsed && active && (
                  <span
                    className="absolute -left-2 top-2 bottom-2 w-[2.5px] rounded-r-full"
                    style={{ backgroundColor: 'var(--accent-meridian)' }}
                  />
                )}
                <span className="flex items-center gap-2.5">
                  <Icon
                    size={15.5}
                    strokeWidth={active ? 1.9 : 1.6}
                    style={{ color: active ? 'var(--accent-meridian)' : 'currentColor' }}
                  />
                  {!collapsed && <span>{item.label}</span>}
                </span>
                {!collapsed && (
                  <span className="font-mono-horology text-[10px] opacity-45">{item.hint}</span>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Bottom Vault, Quiet Ethos & Rail Collapse Toggle */}
      <div className={`space-y-2.5 ${collapsed ? 'w-full flex flex-col items-center' : 'w-full'}`}>
        {!collapsed && (
          <div
            className="px-3 py-2.5 rounded-xl border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)'
            }}
          >
            <p className="font-serif-editorial italic text-[14.5px] leading-snug text-[var(--ink-primary)]">
              “Quiet markers of a life in motion.”
            </p>
            <p className="mt-1.5 font-mono-horology text-[10px] text-[var(--ink-tertiary)]">
              {availableDates.length} {availableDates.length === 1 ? 'day' : 'days'} archived locally
            </p>
          </div>
        )}

        <div className={`flex items-center ${collapsed ? 'flex-col gap-1.5' : 'justify-between gap-1'}`}>
          <button
            type="button"
            onClick={() => void window.daymark.openVaultInExplorer()}
            className={`flex items-center rounded-lg text-left transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer group ${
              collapsed ? 'w-9 h-9 justify-center' : 'flex-1 min-w-0 gap-2 px-2 py-1.5'
            }`}
            title={vaultPath ? `Open Vault: ${vaultPath}` : 'Open local vault folder'}
          >
            <FolderOpen
              size={14.5}
              strokeWidth={1.6}
              className="shrink-0 text-[var(--ink-tertiary)] group-hover:text-[var(--ink-primary)]"
            />
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)] truncate">
                  {vaultFolderName}
                </div>
                <div className="text-[9.5px] text-[var(--ink-tertiary)] truncate">Local JSON Vault</div>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => setGuideModalOpen(true)}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-subtle)] text-[var(--ink-tertiary)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0"
            title="Quick Guide & Shortcuts (?)"
          >
            <HelpCircle size={14.5} strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={() => void toggleSidebarCollapsed()}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-subtle)] text-[var(--ink-tertiary)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0"
            title={collapsed ? 'Expand sidebar ([)' : 'Collapse sidebar to icon rail ([)'}
          >
            {collapsed ? <PanelLeftOpen size={14.5} strokeWidth={1.7} /> : <PanelLeftClose size={14.5} strokeWidth={1.7} />}
          </button>
        </div>
      </div>
    </aside>
  )
}
