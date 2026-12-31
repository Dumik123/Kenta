import { useEffect, useMemo } from 'react'
import AmbientSound from './components/AmbientSound'
import BillSplitter from './components/BillSplitter'
import Header from './components/Header'
import { TABS } from './components/tabs'
import Settings from './components/Settings'
import Tasks from './components/Tasks'
import Timer from './components/Timer'
import { usePersistentState } from './hooks/usePersistentState'
import { deriveAccent, normalizeHex } from './utils/color'
import { STORAGE_KEYS } from './utils/storage'
import { DEFAULT_THEME_ID, getTheme, THEMES } from './utils/themes'

/** Оставляет только допустимое значение, иначе — fallback */
const oneOf = (allowed, fallback) => (value) => (allowed.includes(value) ? value : fallback)

const TAB_IDS = TABS.map((tab) => tab.id)
const THEME_IDS = THEMES.map((theme) => theme.id)

/** Ключ набора акцента → CSS-переменная, которую он переопределяет */
const ACCENT_VARS = {
  accent: '--accent',
  accentFg: '--accent-fg',
  accentText: '--accent-text',
  accentSoft: '--accent-soft',
  glow: '--glow',
}

/** Пишет акцент прямо на <html>: инлайн-стиль побеждает значения темы из index.css. vars = null — родной акцент темы */
function applyAccent(vars) {
  const style = document.documentElement.style
  for (const [key, property] of Object.entries(ACCENT_VARS)) {
    if (vars) style.setProperty(property, vars[key])
    else style.removeProperty(property)
  }
}

function Background() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute -top-32 left-1/2 h-[420px] w-[min(90vw,760px)] -translate-x-1/2 rounded-full bg-accent/15 blur-[110px]" />
      <div className="absolute -right-[10%] top-[30%] hidden h-[380px] w-[380px] rounded-full bg-accent/10 blur-[120px] md:block" />
    </div>
  )
}

export default function App() {
  const [theme, setTheme] = usePersistentState(STORAGE_KEYS.theme, DEFAULT_THEME_ID, oneOf(THEME_IDS, DEFAULT_THEME_ID))
  const [accent, setAccent] = usePersistentState(STORAGE_KEYS.accent, null, normalizeHex)
  const [tab, setTab] = usePersistentState(STORAGE_KEYS.tab, 'focus', oneOf(TAB_IDS, 'focus'))

  const currentTheme = getTheme(theme)
  // Акцент подбирается под текущую тему: один и тот же цвет на тёмном и светлом фоне читается по-разному
  const accentVars = useMemo(() => (accent ? deriveAccent(accent, currentTheme) : null), [accent, currentTheme])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', currentTheme.browserColor)
  }, [theme, currentTheme])

  useEffect(() => {
    applyAccent(accentVars)
  }, [accentVars])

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
          {tab === 'settings' && (
            <Settings theme={theme} onThemeChange={setTheme} accent={accent} onAccentChange={setAccent} />
          )}
        </div>
      </main>
    </div>
  )
}
