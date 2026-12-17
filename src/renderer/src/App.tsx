import { useEffect } from 'react'
import { addDays, toDateKey } from '@shared/time'
import { useDaymarkStore } from './store/useDaymarkStore'
import { ChronicleView } from './components/ChronicleView'
import { CommandPalette } from './components/CommandPalette'
import { HorizonsView } from './components/HorizonsView'
import { OnboardingView } from './components/OnboardingView'
import { PillarsView } from './components/PillarsView'
import { PlanMyDayModal } from './components/PlanMyDayModal'
import { QuickGuideModal } from './components/QuickGuideModal'
import { QuickTraceSpotlight } from './components/QuickTraceSpotlight'
import { ReviewView } from './components/ReviewView'
import { SettingsView } from './components/SettingsView'
import { Sidebar } from './components/Sidebar'
import { Titlebar } from './components/Titlebar'
import { TodayView } from './components/TodayView'

export function App() {
  const isQuickTrace = window.location.hash === '#quick-trace'
  if (isQuickTrace) {
    return <QuickTraceSpotlight />
  }

  return <MainShell />
}

function MainShell() {
  const {
    loading,
    vaultPath,
    activeView,
    setActiveView,
    selectedDate,
    selectDate,
    selectedTraceId,
    deleteTrace,
    bootstrap,
    handleVaultChanged,
    checkMidnightRollover,
    undo,
    redo,
    toggleTheme,
    togglePlanTrack,
    toggleSidebarCollapsed,
    setCommandPaletteOpen,
    setGuideModalOpen,
    toast,
    dismissToast
  } = useDaymarkStore()

  useEffect(() => {
    void bootstrap()
    const unsubscribeVault = window.daymark.onVaultChanged((payload) => {
      void handleVaultChanged(payload)
    })
    const unsubscribeResume = window.daymark.onSystemResume(() => {
      void checkMidnightRollover()
    })
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkMidnightRollover()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    const midnightPoll = setInterval(() => {
      void checkMidnightRollover()
    }, 30000)

    return () => {
      unsubscribeVault()
      unsubscribeResume()
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(midnightPoll)
    }
  }, [])

  // Keyboard mastery: 1-6 views, [ sidebar, Left/Right day step, T today, S Plan track, D theme, Delete trace, Ctrl+P palette, Ctrl+K quick trace, Ctrl+Z/Y undo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        setCommandPaletteOpen(true)
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        void window.daymark.openQuickTrace()
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (typing) return
        e.preventDefault()
        if (e.shiftKey) void redo()
        else void undo()
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        if (typing) return
        e.preventDefault()
        void redo()
        return
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return

      if ((e.key === 'Delete' || e.key === 'Backspace') && activeView === 'today' && selectedTraceId) {
        e.preventDefault()
        void deleteTrace(selectedTraceId)
        return
      }

      if (e.key === '1') setActiveView('today')
      else if (e.key === '2') setActiveView('chronicle')
      else if (e.key === '3') setActiveView('review')
      else if (e.key === '4') setActiveView('horizons')
      else if (e.key === '5') setActiveView('pillars')
      else if (e.key === '6') setActiveView('settings')
      else if (e.key === '[') void toggleSidebarCollapsed()
      else if (e.key === '?') setGuideModalOpen(true)
      else if (e.key.toLowerCase() === 'd') void toggleTheme()
      else if (e.key.toLowerCase() === 's' && activeView === 'today') void togglePlanTrack()
      else if (e.key.toLowerCase() === 't' && activeView === 'today') void selectDate(toDateKey())
      else if (e.key === 'ArrowLeft' && activeView === 'today') void selectDate(addDays(selectedDate, -1))
      else if (e.key === 'ArrowRight' && activeView === 'today') void selectDate(addDays(selectedDate, 1))
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeView, selectedDate, selectedTraceId])

  if (loading) {
    return (
      <div className="h-screen w-screen flex flex-col" style={{ backgroundColor: 'var(--bg-canvas)' }}>
        <Titlebar />
        <div className="flex-1 flex items-center justify-center">
          <span className="font-italic-editorial text-xl text-[var(--ink-secondary)]">
            Opening your archive…
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      <Titlebar />

      {!vaultPath ? (
        <OnboardingView />
      ) : (
        <div className="flex-1 flex min-h-0">
          <Sidebar />
          <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
            {activeView === 'today' && <TodayView />}
            {activeView === 'chronicle' && <ChronicleView />}
            {activeView === 'review' && <ReviewView />}
            {activeView === 'horizons' && <HorizonsView />}
            {activeView === 'pillars' && <PillarsView />}
            {activeView === 'settings' && <SettingsView />}
          </main>
        </div>
      )}

      <CommandPalette />
      <PlanMyDayModal />
      <QuickGuideModal />

      {toast && (
        <div
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-xs font-medium border flex items-center gap-3 ${
            toast.actionLabel ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
          style={{
            backgroundColor: 'var(--ink-primary)',
            color: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-float)'
          }}
        >
          <span>{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.()
                dismissToast()
              }}
              className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-opacity hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-meridian)',
                color: '#FFFFFF'
              }}
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
