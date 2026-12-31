import { useEffect } from 'react'
import AmbientSound from './components/AmbientSound'
import BillSplitter from './components/BillSplitter'
import ErrorBoundary from './components/ErrorBoundary'
import Header, { TABS } from './components/Header'
import Settings from './components/Settings'
import Tasks from './components/Tasks'
import Timer, { DEFAULT_DURATIONS } from './components/Timer'
import { usePersistentState } from './hooks/usePersistentState'
import { clamp } from './utils/helpers'
import { STORAGE_KEYS } from './utils/storage'

const THEME_COLORS = { dark: '#0a0b0d', neon: '#06060a', light: '#f3f4f6' }

/** Оставляет только допустимое значение, иначе — fallback */
const oneOf = (allowed, fallback) => (value) => (allowed.includes(value) ? value : fallback)

const TAB_IDS = TABS.map((tab) => tab.id)

/** Длительности таймера: целые минуты в разумных пределах */
const normalizeDurations = (value) =>
  value && typeof value === 'object'
    ? {
        focus: clamp(Math.round(Number(value.focus)) || DEFAULT_DURATIONS.focus, 1, 180),
        break: clamp(Math.round(Number(value.break)) || DEFAULT_DURATIONS.break, 1, 60),
      }
    : { ...DEFAULT_DURATIONS }

function Background() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute -top-32 left-1/2 h-[420px] w-[min(90vw,760px)] -translate-x-1/2 rounded-full bg-accent/15 blur-[110px]" />
      <div className="absolute -right-[10%] top-[30%] hidden h-[380px] w-[380px] rounded-full bg-accent/10 blur-[120px] md:block" />
    </div>
  )
}

export default function App() {
  const [theme, setTheme] = usePersistentState(
    STORAGE_KEYS.theme,
    'dark',
    oneOf(['dark', 'neon', 'light'], 'dark'),
  )
  const [tab, setTab] = usePersistentState(STORAGE_KEYS.tab, 'focus', oneOf(TAB_IDS, 'focus'))
  const [durations, setDurations] = usePersistentState(
    STORAGE_KEYS.durations,
    { ...DEFAULT_DURATIONS },
    normalizeDurations,
  )

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme])
  }, [theme])

  return (
    <div className="relative isolate min-h-dvh overflow-x-clip">
      <Background />
      <Header tab={tab} onTabChange={setTab} />

      <main className="relative mx-auto w-full max-w-6xl px-4 pb-24 pt-6 sm:px-6 lg:px-8">
        <div key={tab} className="animate-fade-up">
          {tab === 'focus' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)] lg:items-start">
                <ErrorBoundary>
                  <Timer durations={durations} onOpenSettings={() => setTab('settings')} />
                </ErrorBoundary>
                <ErrorBoundary>
                  <Tasks />
                </ErrorBoundary>
              </div>
              <ErrorBoundary>
                <AmbientSound />
              </ErrorBoundary>
            </div>
          )}
          {tab === 'split' && (
            <ErrorBoundary>
              <BillSplitter />
            </ErrorBoundary>
          )}
          {tab === 'settings' && (
            <ErrorBoundary>
              <Settings theme={theme} onThemeChange={setTheme} durations={durations} onDurationsChange={setDurations} />
            </ErrorBoundary>
          )}
        </div>
      </main>
    </div>
  )
}
