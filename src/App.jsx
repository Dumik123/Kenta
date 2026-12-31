import { useEffect, useMemo, useState } from 'react'
import AmbientSound from './components/AmbientSound'
import BillSplitter from './components/BillSplitter'
import Header from './components/Header'
import { TABS } from './components/tabs'
import Settings from './components/Settings'
import Tasks from './components/Tasks'
import Timer from './components/Timer'
import { usePersistentState } from './hooks/usePersistentState'
import { normalizeHex } from './utils/color'
import { uid } from './utils/helpers'
import { STORAGE_KEYS, writeStorage } from './utils/storage'
import {
  BUILTIN_THEMES,
  DEFAULT_THEME_ID,
  getTheme,
  MAX_CUSTOM_THEMES,
  sanitizeCustomThemes,
  themeVars,
} from './utils/themes'

/** Оставляет только допустимое значение, иначе — fallback */
const oneOf = (allowed, fallback) => (value) => (allowed.includes(value) ? value : fallback)

const TAB_IDS = TABS.map((tab) => tab.id)

/** Применяет тему к <html>: все цвета темы — это CSS-переменные, их и пишем инлайн-стилем */
function applyThemeVars(applied) {
  const root = document.documentElement
  root.style.colorScheme = applied.colorScheme
  for (const [name, value] of Object.entries(applied.vars)) root.style.setProperty(name, value)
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
  const [customThemes, setCustomThemes] = usePersistentState(STORAGE_KEYS.customThemes, [], sanitizeCustomThemes)
  const [themeId, setThemeId] = usePersistentState(STORAGE_KEYS.theme, DEFAULT_THEME_ID, (value) =>
    typeof value === 'string' ? value : DEFAULT_THEME_ID,
  )
  const [accent, setAccent] = usePersistentState(STORAGE_KEYS.accent, null, normalizeHex)
  const [tab, setTab] = usePersistentState(STORAGE_KEYS.tab, 'focus', oneOf(TAB_IDS, 'focus'))
  // Тема, которую сейчас правят в редакторе: показываем её вместо выбранной, но никуда не запоминаем
  const [draft, setDraft] = useState(null)

  const themes = useMemo(
    () => [...BUILTIN_THEMES, ...customThemes.map((item) => ({ ...item, custom: true }))],
    [customThemes],
  )
  const theme = getTheme(themeId, themes)
  const shown = draft ?? theme
  // В редакторе акцент палитры не применяем: видим ровно те цвета, что заданы в черновике
  const applied = useMemo(() => themeVars(shown, draft ? null : accent), [shown, draft, accent])

  useEffect(() => {
    document.documentElement.dataset.theme = shown.id
    applyThemeVars(applied)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', applied.vars['--bg'])
    // Стартовый скрипт в index.html применяет сохранённые переменные до первого кадра — без этого мигает.
    // Черновик из редактора не запоминаем: после перезагрузки должна вернуться сохранённая тема.
    if (!draft) writeStorage(STORAGE_KEYS.themeVars, applied)
  }, [applied, shown.id, draft])

  const changeTab = (id) => {
    setDraft(null)
    setTab(id)
  }

  const saveTheme = ({ id, name, colors }) => {
    const saved = { id: id ?? uid(), name: name.trim(), colors }
    setCustomThemes((list) => {
      const updated = list.some((item) => item.id === saved.id)
        ? list.map((item) => (item.id === saved.id ? saved : item))
        : [...list, saved]
      return updated.slice(-MAX_CUSTOM_THEMES)
    })
    setThemeId(saved.id)
    setDraft(null)
  }

  const deleteTheme = (id) => {
    setCustomThemes((list) => list.filter((item) => item.id !== id))
    setThemeId((current) => (current === id ? DEFAULT_THEME_ID : current))
    setDraft((current) => (current?.id === id ? null : current))
  }

  return (
    <div className="relative isolate min-h-dvh overflow-x-clip">
      <Background />
      <Header tab={tab} onTabChange={changeTab} />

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
            <Settings
              theme={theme}
              themes={themes}
              accent={accent}
              draft={draft}
              onThemeChange={setThemeId}
              onAccentChange={setAccent}
              onDraftChange={setDraft}
              onSaveTheme={saveTheme}
              onDeleteTheme={deleteTheme}
            />
          )}
        </div>
      </main>
    </div>
  )
}
