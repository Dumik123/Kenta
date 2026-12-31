import { useCallback, useEffect, useMemo, useState } from 'react'
import AmbientSound from './components/AmbientSound'
import BillSplitter from './components/BillSplitter'
import ErrorBoundary from './components/ErrorBoundary'
import Friends from './components/Friends'
import Header from './components/Header'
import { TABS } from './components/tabs'
import Settings from './components/Settings'
import Stats from './components/Stats'
import Tasks from './components/Tasks'
import Timer from './components/Timer'
import { useFriendsRoom } from './hooks/useFriendsRoom'
import { usePersistentState } from './hooks/usePersistentState'
import { useSplitState } from './hooks/useSplitState'
import { dismissRoomInvite, getRoomInvite, getSharedSplit, useSharedSplitNavigation } from './hooks/useSharedSplit'
import { normalizeHex } from './utils/color'
import { generateRoomCode, sanitizeName } from './utils/friends'
import { uid } from './utils/helpers'
import { DEFAULT_POMODORO, missedFocusSession, sanitizePomodoro } from './utils/pomodoro'
import { recordFocus, sanitizeStats } from './utils/stats'
import { LEGACY_DURATION_KEY, readStorage, STORAGE_KEYS, writeStorage } from './utils/storage'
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

/** Вкладка, которую просят открыть ссылки из хеша: #split=… — сплиттер, #room=… — друзья */
const linkedTab = () => (getSharedSplit() ? 'split' : getRoomInvite() ? 'friends' : null)

/** Прежняя версия хранила только фокус и перерыв и в другом месте — переносим их в новые настройки */
function initialPomodoro() {
  const legacy = readStorage(LEGACY_DURATION_KEY, null)
  return legacy && typeof legacy === 'object'
    ? sanitizePomodoro({ ...DEFAULT_POMODORO, focus: Number(legacy.focus), shortBreak: Number(legacy.break) })
    : DEFAULT_POMODORO
}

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
  useSharedSplitNavigation()
  const [customThemes, setCustomThemes] = usePersistentState(STORAGE_KEYS.customThemes, [], sanitizeCustomThemes)
  const [themeId, setThemeId] = usePersistentState(STORAGE_KEYS.theme, DEFAULT_THEME_ID, (value) =>
    typeof value === 'string' ? value : DEFAULT_THEME_ID,
  )
  const [accent, setAccent] = usePersistentState(STORAGE_KEYS.accent, null, normalizeHex)
  // Открыли ссылку — показываем то, что в ней, а не последнюю вкладку
  const [tab, setTab] = usePersistentState(
    STORAGE_KEYS.tab,
    'focus',
    (saved) => linkedTab() ?? oneOf(TAB_IDS, 'focus')(saved),
  )
  // Тема, которую сейчас правят в редакторе: показываем её вместо выбранной, но никуда не запоминаем
  const [draft, setDraft] = useState(null)

  const [pomodoro, setPomodoro] = usePersistentState(STORAGE_KEYS.pomodoro, initialPomodoro(), sanitizePomodoro)
  const [notify, setNotify] = usePersistentState(STORAGE_KEYS.notify, false, (value) => value === true)
  // При загрузке досчитываем фокус-сессию, которая завершилась, пока вкладка была закрыта:
  // таймер в хранилище ещё стоит на фокусе с моментом завершения в прошлом
  const [stats, setStats] = usePersistentState(STORAGE_KEYS.stats, {}, (saved) => {
    const missed = missedFocusSession(readStorage(STORAGE_KEYS.timer), pomodoro)
    return missed ? recordFocus(sanitizeStats(saved), missed.dateKey, missed.minutes) : sanitizeStats(saved)
  })

  // Расчёт чеков и комната друзей живут здесь: в комнате расчёт общий, и сплиттеру, и комнате нужны одни данные.
  // Приглашение из ссылки уже прочитано (useFriendsRoom) — убираем его из адреса, чтобы не предлагать снова
  const split = useSplitState()
  const [profile, setProfile] = usePersistentState(STORAGE_KEYS.profile, '', sanitizeName)
  const [timerActivity, setTimerActivity] = useState(null)
  const room = useFriendsRoom({
    name: profile,
    timer: timerActivity,
    stats,
    split,
    onMergedSplit: split.applyMerged,
  })
  useEffect(() => {
    if (getRoomInvite()) dismissRoomInvite()
  }, [])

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

  const onFocusCompleted = useCallback(
    (dateKey, minutes) => setStats((current) => recordFocus(current, dateKey, minutes)),
    [setStats],
  )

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
          {/* Каждый блок — за границей ошибок: сбой одного не гасит всё приложение */}
          {tab === 'focus' && (
            // На десктопе: таймер и звук слева, статистика под ними, задачи справа во всю высоту.
            // На телефоне порядок такой: таймер, задачи, статистика.
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)] lg:grid-rows-[auto_1fr] lg:items-start">
              <div className="space-y-6">
                <ErrorBoundary>
                  <Timer
                    pomodoro={pomodoro}
                    stats={stats}
                    notify={notify}
                    onFocusCompleted={onFocusCompleted}
                    onTimerActivity={setTimerActivity}
                    onOpenSettings={() => changeTab('settings')}
                  />
                </ErrorBoundary>
                <ErrorBoundary>
                  <AmbientSound />
                </ErrorBoundary>
              </div>
              <ErrorBoundary>
                <Tasks className="lg:row-span-2" />
              </ErrorBoundary>
              <ErrorBoundary>
                <Stats stats={stats} />
              </ErrorBoundary>
            </div>
          )}
          {tab === 'split' && (
            <ErrorBoundary>
              <BillSplitter
                members={split.members}
                expenses={split.expenses}
                actions={split}
                share={split.share}
                friendsOnline={room.status === 'online' ? room.friends.length : 0}
              />
            </ErrorBoundary>
          )}
          {tab === 'friends' && (
            <ErrorBoundary>
              <Friends
                room={room}
                name={profile}
                onNameChange={setProfile}
                onCreate={() => room.join(generateRoomCode())}
              />
            </ErrorBoundary>
          )}
          {tab === 'settings' && (
            <ErrorBoundary>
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
                pomodoro={pomodoro}
                onPomodoroChange={setPomodoro}
                notify={notify}
                onNotifyChange={setNotify}
              />
            </ErrorBoundary>
          )}
        </div>
      </main>
    </div>
  )
}
