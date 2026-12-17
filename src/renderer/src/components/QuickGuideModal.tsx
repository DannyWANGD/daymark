import { BookOpen, ExternalLink, Keyboard, Sparkles, X, Zap } from 'lucide-react'
import { useEffect } from 'react'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { DaymarkEmblem } from './CategoryIcon'

export const APP_VERSION = '1.4.0'
export const REPO_URL = 'https://github.com/DannyWANGD/daymark'

const GUIDE_CARDS = [
  {
    step: '01',
    title: 'Capture as you begin',
    body: 'Press Alt+Shift+Space from any app, click a Horizon chip in Stream, or drag straight onto the 24-hour rail. Switching tasks automatically closes the previous one.'
  },
  {
    step: '02',
    title: 'Add texture without friction',
    body: 'Jot multi-line field notes in Inspector (they grow live inside taller timeline blocks), paste screenshots with Ctrl+V, or right-click any block to switch category & sub-category.'
  },
  {
    step: '03',
    title: 'Close days & seasons calmly',
    body: 'Explore Month 30×24h & Year Atlas in Chronicle. Connect an optional DeepSeek / Ollama / OpenAI key in Settings for Daily, Weekly & Monthly reviews with divergent stories & curiosities.'
  }
]

const SHORTCUT_GROUPS: { group: string; items: { keys: string; desc: string }[] }[] = [
  {
    group: 'Navigation & Canvas',
    items: [
      { keys: '1 – 6', desc: 'Switch primary views' },
      { keys: 'Ctrl + P', desc: 'Command Palette (jump date / search)' },
      { keys: '[', desc: 'Collapse / expand sidebar icon rail' },
      { keys: '← / →', desc: 'Step days on Today canvas' },
      { keys: 'T', desc: 'Jump back to Today' },
      { keys: 'S', desc: 'Toggle optional Plan vs. Actual lane' },
      { keys: 'D', desc: 'Switch Alabaster / Warm Dusk theme' }
    ]
  },
  {
    group: 'Timeline & Capture',
    items: [
      { keys: 'Alt + Shift + Space', desc: 'System-wide floating Quick Trace' },
      { keys: 'Ctrl + K', desc: 'Open Quick Trace inside Daymark' },
      { keys: 'Right-Click', desc: 'Switch category, sub-category or duplicate' },
      { keys: 'Double-Click', desc: 'Rename any trace inline' },
      { keys: 'Alt + Drag', desc: 'Duplicate a block to a new time' },
      { keys: 'Del / Backspace', desc: 'Remove selected trace (with Undo toast)' },
      { keys: 'Ctrl + Z / Y', desc: 'Undo / Redo timeline edits' },
      { keys: 'Ctrl + V', desc: 'Paste clipboard image into selected trace' }
    ]
  }
]

export function QuickGuideModal() {
  const { guideModalOpen, setGuideModalOpen } = useDaymarkStore()

  useEffect(() => {
    if (!guideModalOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideModalOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [guideModalOpen])

  if (!guideModalOpen) return null

  return (
    <div
      onClick={() => setGuideModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[740px] max-h-[86vh] rounded-2xl border flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)'
        }}
      >
        {/* Header */}
        <div
          className="px-6 py-4 border-b flex items-center justify-between gap-4 shrink-0"
          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-3">
            <DaymarkEmblem size={20} />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-serif-editorial text-[22px] leading-none text-[var(--ink-primary)]">
                  Daymark Quick Guide
                </h2>
                <span
                  className="font-mono-horology text-[10px] px-2 py-0.5 rounded-full border"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--accent-meridian)'
                  }}
                >
                  v{APP_VERSION}
                </span>
              </div>
              <p className="text-[11.5px] text-[var(--ink-secondary)] mt-1">
                100% local-first hourly life archive · Quiet markers of a life in motion
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setGuideModalOpen(false)}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* 3-Step Workflow */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {GUIDE_CARDS.map((card) => (
              <div
                key={card.step}
                className="p-4 rounded-xl border space-y-2"
                style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="font-mono-horology text-[10.5px] text-[var(--accent-meridian)]">
                  STEP {card.step}
                </div>
                <div className="font-serif-editorial text-[17px] leading-snug text-[var(--ink-primary)]">
                  {card.title}
                </div>
                <p className="text-[11.5px] leading-relaxed text-[var(--ink-secondary)]">{card.body}</p>
              </div>
            ))}
          </div>

          {/* Subtle Pro Tips Strip */}
          <div
            className="px-4 py-3 rounded-xl border flex flex-wrap items-center gap-x-6 gap-y-2 text-[11.5px] text-[var(--ink-secondary)]"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
          >
            <span className="flex items-center gap-1.5 text-[var(--ink-primary)] font-medium">
              <Sparkles size={12.5} style={{ color: 'var(--accent-meridian)' }} />
              Hidden Gestures:
            </span>
            <span>Drag vertical splitters to resize Yesterday / Today & Stream</span>
            <span>·</span>
            <span>Hover empty gaps to 1-click fill</span>
            <span>·</span>
            <span>Double-click divider to reset 4:6</span>
          </div>

          {/* Keyboard & Mouse Mastery */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 font-mono-horology text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-tertiary)]">
              <Keyboard size={12.5} style={{ color: 'var(--accent-meridian)' }} />
              <span>Keyboard & Mouse Mastery</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {SHORTCUT_GROUPS.map((grp) => (
                <div
                  key={grp.group}
                  className="p-3.5 rounded-xl border space-y-2"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
                >
                  <div className="text-[11px] font-medium text-[var(--ink-primary)] pb-1 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                    {grp.group}
                  </div>
                  <div className="space-y-1.5">
                    {grp.items.map((item) => (
                      <div key={item.keys} className="flex items-center justify-between gap-2 text-[11.5px]">
                        <span className="text-[var(--ink-secondary)]">{item.desc}</span>
                        <kbd
                          className="shrink-0 font-mono-horology text-[10px] px-1.5 py-0.5 rounded border"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--ink-primary)'
                          }}
                        >
                          {item.keys}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer with Version, Docs & Feedback Links */}
        <div
          className="px-6 py-3 border-t flex flex-wrap items-center justify-between gap-3 shrink-0 text-[11.5px]"
          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-4">
            <a
              href={`${REPO_URL}/blob/main/docs/GUIDE_zh.md`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)] hover:text-[var(--accent-meridian)] transition-colors"
            >
              <BookOpen size={12} />
              <span>中文使用指南</span>
              <ExternalLink size={10} />
            </a>
            <a
              href={`${REPO_URL}/issues/new/choose`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)] hover:text-[var(--accent-meridian)] transition-colors"
            >
              <Zap size={12} />
              <span>Report Issue / Beta Feedback</span>
              <ExternalLink size={10} />
            </a>
          </div>
          <span className="font-mono-horology text-[10.5px] text-[var(--ink-tertiary)]">
            Press ? anytime to open · ESC to close
          </span>
        </div>
      </div>
    </div>
  )
}
