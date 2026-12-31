import { useEffect } from 'react'
import AmbientSound from './components/AmbientSound'
import BillSplitter from './components/BillSplitter'
import Header from './components/Header'
import { TABS } from './components/tabs'
import Settings from './components/Settings'
import Tasks from './components/Tasks'
import Timer from './components/Timer'
import { usePersistentState } from './hooks/usePersistentState'
import { STORAGE_KEYS } from './utils/storage'

const THEME_COLORS = { dark: '#0a0b0d', neon: '#06060a', light: '#f3f4f6' }

/** Оставляет только допустимое значение, иначе — fallback */
const oneOf = (allowed, fallback) => (value) => (allowed.includes(value) ? value : fallback)

const TAB_IDS = TABS.map((tab) => tab.id)

function Background() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute -top-32 left-1/2 h-[420px] w-[min(90vw,760px)] -translate-x-1/2 rounded-full bg-accent/15 blur-[110px]" />
      <div className="absolute -right-[10%] top-[30%] hidden h-[380px] w-[380px] rounded-full bg-accent/10 blur-[120px] md:block" />
    </div>
  )
}

export default function App() {
  const [theme, setTheme] = usePersistentState(STORAGE_KEYS.theme, 'dark', oneOf(['dark', 'neon', 'light'], 'dark'))
  const [tab, setTab] = usePersistentState(STORAGE_KEYS.tab, 'focus', oneOf(TAB_IDS, 'focus'))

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
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)] lg:items-start">
              <div className="space-y-6">
                <Timer />
                <AmbientSound />
              </div>
              <Tasks />
            </div>
          )}
          {tab === 'split' && <BillSplitter />}
          {tab === 'settings' && <Settings theme={theme} onThemeChange={setTheme} />}
        </div>
      </main>
    </div>
  )
}
