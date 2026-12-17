import { Bell, Calendar, CheckCircle2, FolderOpen, HelpCircle, Keyboard, ShieldCheck, Sparkles, Type, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AIProviderType, AITestResult, AppSettings, FontPreset } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { APP_VERSION, REPO_URL } from './QuickGuideModal'

const SHORTCUTS = [
  { keys: '1 – 6', desc: 'Switch primary views' },
  { keys: 'Ctrl + P', desc: 'Open Command Palette (jump date / search / actions)' },
  { keys: '[', desc: 'Collapse / expand sidebar icon rail' },
  { keys: '?', desc: 'Open Quick Guide & Shortcuts' },
  { keys: '← / →', desc: 'Step days on Today canvas' },
  { keys: 'S', desc: 'Toggle Plan vs. Actual split lane' },
  { keys: 'T', desc: 'Return to Today' },
  { keys: 'D', desc: 'Toggle Alabaster / Warm Dusk theme' },
  { keys: 'Ctrl + K', desc: 'Open Quick Trace spotlight' },
  { keys: 'Alt + Shift + Space', desc: 'System-wide Quick Trace from any app' },
  { keys: 'Right-Click', desc: 'Switch category & sub-category on any block' },
  { keys: 'Del / Backspace', desc: 'Remove selected trace (with Undo toast)' },
  { keys: 'Ctrl + Z / Y', desc: 'Undo / Redo timeline changes' },
  { keys: 'Alt + Drag', desc: 'Duplicate a trace block on the timeline' },
  { keys: 'Double-Click', desc: 'Rename a trace block inline' },
  { keys: 'Ctrl + V', desc: 'Paste clipboard screenshot into selected trace' }
]

const FONT_PRESETS: {
  id: FontPreset
  title: string
  spec: string
  sampleText: string
  sampleFont: string
}[] = [
  {
    id: 'editorial',
    title: 'Editorial Journal',
    spec: 'Newsreader + Manrope + IBM Plex Mono',
    sampleText: 'December 16, 2026',
    sampleFont: '"Newsreader", Georgia, serif'
  },
  {
    id: 'atelier',
    title: 'Geometric Studio',
    spec: 'Plus Jakarta + Manrope + Geist Mono',
    sampleText: 'December 16, 2026',
    sampleFont: '"Plus Jakarta Sans", sans-serif'
  },
  {
    id: 'swiss',
    title: 'Precision Swiss',
    spec: 'Geist + Geist Mono (Linear feel)',
    sampleText: 'December 16, 2026',
    sampleFont: '"Geist Variable", sans-serif'
  }
]

const DEEPSEEK_MODELS = [
  { id: 'deepseek-chat', label: 'deepseek-chat (V3 · Fast)' },
  { id: 'deepseek-reasoner', label: 'deepseek-reasoner (R1 · Deep)' }
]

export function SettingsView() {
  const { vaultPath, hasCalendarIcs, settings, saveSettings, initializeVault, reloadSelectedDay, setGuideModalOpen, showToast } =
    useDaymarkStore()
  const [draft, setDraft] = useState<AppSettings>(settings)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<AITestResult | null>(null)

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
      deepseek: { endpoint: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
      ollama: { endpoint: 'http://localhost:11434', model: 'llama3.2' },
      openai: { endpoint: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
      gemini: { endpoint: 'https://generativelanguage.googleapis.com', model: 'gemini-2.5-flash' }
    }
    setTestResult(null)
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

  const handleTestAI = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      await commit(draft)
      const res = await window.daymark.testAIConnection(draft.ai)
      setTestResult(res)
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Header */}
      <div
        className="shrink-0 px-6 pt-5 pb-4 border-b flex flex-wrap items-center justify-between gap-4"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-serif-editorial text-[24px] leading-tight text-[var(--ink-primary)]">
              Settings
            </h1>
            <span
              className="font-mono-horology text-[10.5px] px-2 py-0.5 rounded-full border"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-tertiary)' }}
            >
              Daymark v{APP_VERSION}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            Local vault ownership, typography, visual calm, system tray ergonomics, and opt-in DeepSeek / AI configuration.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setGuideModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <HelpCircle size={13} />
            <span>Quick Guide</span>
          </button>
          <a
            href={`${REPO_URL}/issues/new/choose`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-xl border text-xs text-[var(--ink-secondary)] hover:text-[var(--accent-meridian)] hover:bg-[var(--bg-subtle)] transition-colors"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            Beta Feedback ↗
          </a>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="max-w-[840px] space-y-5 pb-8">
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
                <h2 className="font-serif-editorial text-[19px] leading-none text-[var(--ink-primary)]">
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

          {/* Appearance & Typography */}
          <section
            className="p-5 rounded-2xl border space-y-5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-subtle)'
            }}
          >
            <h2 className="font-serif-editorial text-[19px] leading-none text-[var(--ink-primary)]">
              Appearance, Typography & Ergonomics
            </h2>

            {/* Theme Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {
                    id: 'alabaster',
                    title: 'Alabaster Paper',
                    desc: 'Warm sunlit paper & soft carbon ink',
                    swatchBg: '#F7F5F0',
                    swatchFg: '#1B1A18'
                  },
                  {
                    id: 'obsidian',
                    title: 'Warm Dusk',
                    desc: 'Lifted warm charcoal & parchment text — gentle on the eyes',
                    swatchBg: '#1D1C1A',
                    swatchFg: '#E8E4DB'
                  }
                ] as const
              ).map((t) => {
                const active = draft.theme === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void commit({ ...draft, theme: t.id }, `Switched to ${t.title}`)}
                    className="p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-3"
                    style={{
                      backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                      borderColor: active ? 'var(--ink-primary)' : 'var(--border-hairline)'
                    }}
                  >
                    <span
                      className="w-8 h-8 rounded-lg border shrink-0 flex items-center justify-center text-xs font-medium"
                      style={{
                        backgroundColor: t.swatchBg,
                        color: t.swatchFg,
                        borderColor: 'var(--border-strong)'
                      }}
                    >
                      Aa
                    </span>
                    <div>
                      <div className="text-[13px] font-medium text-[var(--ink-primary)]">{t.title}</div>
                      <div className="text-[11px] text-[var(--ink-secondary)] mt-0.5">{t.desc}</div>
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Minimalist Typography Preset Picker */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)]">
                <Type size={12} />
                <span>Typography Pairing</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {FONT_PRESETS.map((fp) => {
                  const active = (draft.fontPreset || 'editorial') === fp.id
                  return (
                    <button
                      key={fp.id}
                      type="button"
                      onClick={() => void commit({ ...draft, fontPreset: fp.id }, `Typography: ${fp.title}`)}
                      className="p-3.5 rounded-xl border text-left transition-all cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                        borderColor: active ? 'var(--ink-primary)' : 'var(--border-hairline)'
                      }}
                    >
                      <div
                        className="text-[19px] leading-snug text-[var(--ink-primary)] tracking-tight"
                        style={{ fontFamily: fp.sampleFont }}
                      >
                        {fp.sampleText}
                      </div>
                      <div className="text-[11.5px] font-medium text-[var(--ink-secondary)] mt-1">
                        {fp.title}
                      </div>
                      <div className="font-mono-horology text-[10px] text-[var(--ink-tertiary)] mt-0.5">
                        {fp.spec}
                      </div>
                    </button>
                  )
                })}
              </div>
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
                className="w-4 h-4 accent-[#DF8B62] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between pt-2 border-t cursor-pointer" style={{ borderColor: 'var(--border-hairline)' }}>
              <div>
                <div className="text-xs font-medium text-[var(--ink-primary)]">Launch silently in System Tray at Windows login</div>
                <div className="text-[11px] text-[var(--ink-secondary)]">
                  Starts quietly in the background when you sign in to Windows (packaged app).
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(draft.launchAtLogin)}
                onChange={(e) =>
                  void commit(
                    { ...draft, launchAtLogin: e.target.checked },
                    e.target.checked ? 'Will launch silently at login' : 'Disabled launch at login'
                  )
                }
                className="w-4 h-4 accent-[#DF8B62] cursor-pointer"
              />
            </label>

            {/* Gentle Check-in Nudge & .ics Calendar Overlay */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
              <div>
                <label className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)] mb-1.5">
                  <Bell size={11.5} />
                  <span>Gentle Check-In Nudge</span>
                </label>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { v: 0, label: 'Off' },
                      { v: 60, label: 'Every 1h' },
                      { v: 120, label: 'Every 2h' }
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.v}
                      type="button"
                      onClick={() =>
                        void commit(
                          { ...draft, nudgeIntervalMin: opt.v },
                          opt.v === 0 ? 'Hourly nudge disabled' : `Quiet check-in every ${opt.v / 60}h`
                        )
                      }
                      className="px-3 py-1.5 rounded-lg border text-xs cursor-pointer"
                      style={{
                        backgroundColor:
                          (draft.nudgeIntervalMin || 0) === opt.v ? 'var(--ink-primary)' : 'var(--bg-elevated)',
                        borderColor:
                          (draft.nudgeIntervalMin || 0) === opt.v ? 'var(--ink-primary)' : 'var(--border-hairline)',
                        color:
                          (draft.nudgeIntervalMin || 0) === opt.v ? 'var(--bg-surface)' : 'var(--ink-secondary)'
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)] mb-1.5">
                  <Calendar size={11.5} />
                  <span>Local Calendar Overlay (.ics)</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await window.daymark.importIcsCalendar()
                      if (res) {
                        await reloadSelectedDay()
                        showToast(`Imported ${res.count} events from ${res.fileName}`)
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    {hasCalendarIcs ? 'Replace .ics File' : 'Import .ics Schedule'}
                  </button>
                  {hasCalendarIcs && (
                    <button
                      type="button"
                      onClick={async () => {
                        await window.daymark.clearIcsCalendar()
                        await reloadSelectedDay()
                        showToast('Cleared calendar overlay')
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs text-[var(--ink-secondary)] hover:text-[var(--accent-meridian)] cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Opt-in AI Review Section — with Dedicated DeepSeek Provider */}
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
                <h2 className="font-serif-editorial text-[19px] leading-none text-[var(--ink-primary)]">
                  Optional AI Companion (DeepSeek / Ollama / BYOK)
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
                      e.target.checked ? 'AI Companion enabled on demand' : 'Returned to 100% offline mode'
                    )
                  }
                  className="w-4 h-4 accent-[#DF8B62] cursor-pointer"
                />
              </label>
            </div>

            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              Strictly on-demand. When enabled, you can use AI inside <strong className="font-medium text-[var(--ink-primary)]">Review</strong> (synthesize reflections & ask your archive questions) and inside <strong className="font-medium text-[var(--ink-primary)]">Today → Stream</strong> (turn a casual paragraph into 24-hour time blocks).
            </p>

            {draft.ai.enabled && (
              <div className="space-y-3.5 pt-1">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'deepseek', label: 'DeepSeek' },
                      { id: 'ollama', label: 'Local Ollama' },
                      { id: 'openai', label: 'OpenAI-Compatible' },
                      { id: 'gemini', label: 'Google Gemini' }
                    ] as { id: AIProviderType; label: string }[]
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleProviderChange(p.id)}
                      className="px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors"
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

                {/* DeepSeek quick model switcher */}
                {draft.ai.provider === 'deepseek' && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {DEEPSEEK_MODELS.map((m) => {
                      const active = draft.ai.model === m.id
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => void commit({ ...draft, ai: { ...draft.ai, model: m.id } })}
                          className="px-2.5 py-1 rounded-lg border font-mono-horology text-[11px] cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--accent-meridian-soft)' : 'transparent',
                            borderColor: active ? 'var(--accent-meridian)' : 'var(--border-hairline)',
                            color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                          }}
                        >
                          {m.label}
                        </button>
                      )
                    })}
                  </div>
                )}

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
                      {draft.ai.provider === 'deepseek' ? 'DeepSeek API Key (sk-..., Stored Locally Only)' : 'API Key (Stored Locally Only)'}
                    </label>
                    <input
                      type="password"
                      value={draft.ai.apiKey}
                      onChange={(e) => setDraft({ ...draft, ai: { ...draft.ai, apiKey: e.target.value } })}
                      onBlur={() => void commit(draft, 'Saved API key locally')}
                      placeholder={draft.ai.provider === 'deepseek' ? 'sk-...' : 'Paste your personal API key...'}
                      className="w-full px-3 py-1.5 rounded-lg border font-mono-horology text-xs outline-none selectable"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={testing}
                    onClick={() => void handleTestAI()}
                    className="px-3.5 py-2 rounded-xl border text-xs font-medium hover:bg-[var(--bg-subtle)] disabled:opacity-40 cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    {testing ? 'Testing Connection…' : 'Test Connection'}
                  </button>

                  {testResult && (
                    <span className="flex items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
                      {testResult.ok ? (
                        <CheckCircle2 size={14} className="text-[#5C7C66] shrink-0" />
                      ) : (
                        <XCircle size={14} className="text-[#DF8B62] shrink-0" />
                      )}
                      <span className="selectable">{testResult.message}</span>
                    </span>
                  )}
                </div>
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
              <h2 className="font-serif-editorial text-[19px] leading-none text-[var(--ink-primary)]">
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
