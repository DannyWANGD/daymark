import { FolderOpen, Keyboard, ShieldCheck, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AIProviderType, AppSettings } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'

const SHORTCUTS = [
  { keys: '1 – 5', desc: 'Switch primary views' },
  { keys: '← / →', desc: 'Previous / next day on Today canvas' },
  { keys: 'T', desc: 'Return to Today' },
  { keys: 'D', desc: 'Toggle Alabaster / Obsidian theme' },
  { keys: 'Ctrl + K', desc: 'Open Quick Trace spotlight' },
  { keys: 'Alt + Shift + Space', desc: 'System-wide Quick Trace from any app' },
  { keys: 'Ctrl + Z / Y', desc: 'Undo / Redo timeline changes' },
  { keys: 'Alt + Drag', desc: 'Duplicate a trace block on the timeline' },
  { keys: 'Shift + Drag', desc: 'Fine 5-minute precision snapping' },
  { keys: 'Ctrl + V', desc: 'Paste clipboard screenshot into selected trace' }
]

export function SettingsView() {
  const { vaultPath, settings, saveSettings, initializeVault, showToast } = useDaymarkStore()
  const [draft, setDraft] = useState<AppSettings>(settings)

  useEffect(() => {
    setDraft(settings)
  }, [settings])

  const commit = async (next: AppSettings, toastMsg?: string) => {
    setDraft(next)
    await saveSettings(next)
    if (toastMsg) showToast(toastMsg)
  }

  const handleSwitchVault = async () => {
    const selected = await window.daymark.selectVaultFolder()
    if (!selected) return
    await initializeVault(selected, false)
  }

  const handleSeedSample = async () => {
    if (!vaultPath) return
    await initializeVault(vaultPath, true)
  }

  const handleProviderChange = (provider: AIProviderType) => {
    const defaults: Record<AIProviderType, { endpoint: string; model: string }> = {
      none: { endpoint: '', model: '' },
      ollama: { endpoint: 'http://localhost:11434', model: 'llama3.2' },
      openai: { endpoint: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
      gemini: { endpoint: 'https://generativelanguage.googleapis.com', model: 'gemini-2.5-flash' }
    }
    void commit({
      ...draft,
      ai: {
        ...draft.ai,
        provider,
        endpoint: defaults[provider].endpoint,
        model: defaults[provider].model
      }
    })
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Header */}
      <div
        className="shrink-0 px-6 pt-5 pb-4 border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <h1 className="font-serif-editorial text-[30px] leading-none text-[var(--ink-primary)]">
          Settings
        </h1>
        <p className="mt-1.5 text-xs text-[var(--ink-secondary)]">
          Local vault ownership, visual calm, system tray ergonomics, and opt-in AI configuration.
        </p>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="max-w-[820px] space-y-5 pb-8">
          {/* Local Vault Section */}
          <section
            className="p-5 rounded-2xl border space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} style={{ color: 'var(--accent-meridian)' }} />
                <h2 className="font-serif-editorial text-[22px] leading-none text-[var(--ink-primary)]">
                  Local Vault Storage
                </h2>
              </div>
              <span className="font-mono-horology text-[10.5px] text-[var(--ink-tertiary)]">
                100% On-Device JSON
              </span>
            </div>

            <div
              className="px-3.5 py-2.5 rounded-xl border font-mono-horology text-xs text-[var(--ink-primary)] selectable break-all"
              style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
            >
              {vaultPath}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void window.daymark.openVaultInExplorer()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <FolderOpen size={13} />
                <span>Open in Explorer</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSwitchVault()}
                className="px-3.5 py-2 rounded-xl border text-xs font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}
              >
                Switch Vault Folder
              </button>
              <button
                type="button"
                onClick={() => void handleSeedSample()}
                className="px-3.5 py-2 rounded-xl border text-xs font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}
                title="Only fills empty days; existing recorded days are never overwritten"
              >
                Fill Empty Days with 14-Day Sample
              </button>
            </div>
          </section>

          {/* Appearance & Ergonomics */}
          <section
            className="p-5 rounded-2xl border space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <h2 className="font-serif-editorial text-[22px] leading-none text-[var(--ink-primary)]">
              Appearance & Desktop Ergonomics
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  { id: 'alabaster', title: 'Alabaster Paper', desc: 'Warm daylight paper & charcoal ink' },
                  { id: 'obsidian', title: 'Obsidian Ink', desc: 'Matte evening slate & warm bone typography' }
                ] as const
              ).map((t) => {
                const active = draft.theme === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void commit({ ...draft, theme: t.id }, `Switched to ${t.title}`)}
                    className="p-3.5 rounded-xl border text-left transition-all cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                      borderColor: active ? 'var(--ink-primary)' : 'var(--border-hairline)'
                    }}
                  >
                    <div className="text-[13px] font-medium text-[var(--ink-primary)]">{t.title}</div>
                    <div className="text-[11px] text-[var(--ink-secondary)] mt-0.5">{t.desc}</div>
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)] mb-1.5">
                  Timeline Magnetic Snap
                </label>
                <div className="flex items-center gap-1.5">
                  {([5, 15, 30] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => void commit({ ...draft, snapMinutes: m })}
                      className="px-3 py-1.5 rounded-lg border font-mono-horology text-xs cursor-pointer"
                      style={{
                        backgroundColor: draft.snapMinutes === m ? 'var(--ink-primary)' : 'var(--bg-elevated)',
                        borderColor: draft.snapMinutes === m ? 'var(--ink-primary)' : 'var(--border-hairline)',
                        color: draft.snapMinutes === m ? 'var(--bg-surface)' : 'var(--ink-secondary)'
                      }}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)] mb-1.5">
                  Global Quick Trace Hotkey
                </label>
                <input
                  value={draft.globalHotkey}
                  onChange={(e) => setDraft({ ...draft, globalHotkey: e.target.value })}
                  onBlur={() => void commit(draft, 'Updated global hotkey')}
                  className="w-full px-3 py-1.5 rounded-lg border font-mono-horology text-xs outline-none selectable"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                />
              </div>
            </div>

            <label className="flex items-center justify-between pt-2 border-t cursor-pointer" style={{ borderColor: 'var(--border-hairline)' }}>
              <div>
                <div className="text-xs font-medium text-[var(--ink-primary)]">Keep Daymark resting in System Tray on close</div>
                <div className="text-[11px] text-[var(--ink-secondary)]">
                  Closing the window hides Daymark quietly in the tray so your global Quick Trace hotkey stays instant.
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.closeToTray}
                onChange={(e) => void commit({ ...draft, closeToTray: e.target.checked })}
                className="w-4 h-4 accent-[#B85D3B] cursor-pointer"
              />
            </label>
          </section>

          {/* Opt-in AI Review Section */}
          <section
            className="p-5 rounded-2xl border space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles size={15} style={{ color: 'var(--accent-meridian)' }} />
                <h2 className="font-serif-editorial text-[22px] leading-none text-[var(--ink-primary)]">
                  Optional AI Reflection (BYOK / Local Ollama)
                </h2>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <span className="text-[var(--ink-secondary)]">
                  {draft.ai.enabled ? 'Enabled' : 'Disabled (Offline)'}
                </span>
                <input
                  type="checkbox"
                  checked={draft.ai.enabled}
                  onChange={(e) =>
                    void commit(
                      { ...draft, ai: { ...draft.ai, enabled: e.target.checked } },
                      e.target.checked ? 'AI Reflection enabled on demand' : 'Returned to 100% offline mode'
                    )
                  }
                  className="w-4 h-4 accent-[#B85D3B] cursor-pointer"
                />
              </label>
            </div>

            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              Strictly on-demand. Daymark never sends a single byte until you enable this option and explicitly press{' '}
              <strong className="font-medium text-[var(--ink-primary)]">Synthesize Reflection</strong> inside the Review tab.
            </p>

            {draft.ai.enabled && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'ollama', label: 'Local Ollama' },
                      { id: 'openai', label: 'OpenAI-Compatible' },
                      { id: 'gemini', label: 'Google Gemini' }
                    ] as { id: AIProviderType; label: string }[]
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleProviderChange(p.id)}
                      className="px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: draft.ai.provider === p.id ? 'var(--ink-primary)' : 'var(--bg-elevated)',
                        borderColor: draft.ai.provider === p.id ? 'var(--ink-primary)' : 'var(--border-hairline)',
                        color: draft.ai.provider === p.id ? 'var(--bg-surface)' : 'var(--ink-secondary)'
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {draft.ai.provider !== 'gemini' && (
                    <div>
                      <label className="block text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)] mb-1">
                        Endpoint URL
                      </label>
                      <input
                        value={draft.ai.endpoint}
                        onChange={(e) =>
                          setDraft({ ...draft, ai: { ...draft.ai, endpoint: e.target.value } })
                        }
                        onBlur={() => void commit(draft, 'Saved AI settings')}
                        className="w-full px-3 py-1.5 rounded-lg border font-mono-horology text-xs outline-none selectable"
                        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)] mb-1">
                      Model Name
                    </label>
                    <input
                      value={draft.ai.model}
                      onChange={(e) => setDraft({ ...draft, ai: { ...draft.ai, model: e.target.value } })}
                      onBlur={() => void commit(draft, 'Saved AI settings')}
                      className="w-full px-3 py-1.5 rounded-lg border font-mono-horology text-xs outline-none selectable"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                    />
                  </div>
                </div>

                {draft.ai.provider !== 'ollama' && (
                  <div>
                    <label className="block text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)] mb-1">
                      API Key (Stored Locally Only)
                    </label>
                    <input
                      type="password"
                      value={draft.ai.apiKey}
                      onChange={(e) => setDraft({ ...draft, ai: { ...draft.ai, apiKey: e.target.value } })}
                      onBlur={() => void commit(draft, 'Saved AI key locally')}
                      placeholder="Paste your personal API key..."
                      className="w-full px-3 py-1.5 rounded-lg border font-mono-horology text-xs outline-none selectable"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                    />
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Keyboard Ergonomics Reference */}
          <section
            className="p-5 rounded-2xl border space-y-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <div className="flex items-center gap-2">
              <Keyboard size={15} className="text-[var(--ink-secondary)]" />
              <h2 className="font-serif-editorial text-[22px] leading-none text-[var(--ink-primary)]">
                Keyboard Craft
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 pt-1">
              {SHORTCUTS.map((s) => (
                <div
                  key={s.keys}
                  className="flex items-center justify-between py-1.5 border-b text-xs"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <span className="text-[var(--ink-secondary)]">{s.desc}</span>
                  <span className="font-mono-horology text-[11px] px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--ink-primary)]">
                    {s.keys}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
