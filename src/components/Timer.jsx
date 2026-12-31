import { useEffect, useEffectEvent } from 'react'
import { Coffee, Keyboard, Pause, Play, RotateCcw, Sparkles, Target } from 'lucide-react'
import { usePersistentState } from '../hooks/usePersistentState'
import { playChime, unlockAudio } from '../utils/audio'
import { clamp, formatTime, localDateKey } from '../utils/helpers'
import { STORAGE_KEYS } from '../utils/storage'
import { focusRing } from './styles'
import { Button, Card, CardHeader } from './ui'

const DURATIONS = { focus: 25 * 60, break: 5 * 60 }

const MODES = [
  { id: 'focus', label: 'Фокус', minutes: 25, icon: Target },
  { id: 'break', label: 'Перерыв', minutes: 5, icon: Coffee },
]

const RADIUS = 46
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/** Счётчик завершённых сессий за сегодня */
function normalizeSessions(sessions) {
  if (sessions && sessions.date === localDateKey() && Number.isFinite(sessions.count)) return sessions
  return { date: localDateKey(), count: 0 }
}

function createTimerState() {
  return { mode: 'focus', remaining: DURATIONS.focus, endsAt: null, sessions: normalizeSessions(null) }
}

/** Восстанавливает таймер после перезагрузки страницы */
function normalizeTimer(saved) {
  if (!saved || typeof saved !== 'object' || !(saved.mode in DURATIONS)) return createTimerState()
  let { mode } = saved
  let remaining = clamp(Number(saved.remaining) || DURATIONS[mode], 0, DURATIONS[mode])
  let sessions = normalizeSessions(saved.sessions)

  if (saved.endsAt !== null && saved.endsAt !== undefined) {
    // Таймер тикал, пока вкладка была закрыта — досчитываем от момента завершения
    remaining = Math.max(0, Math.ceil((saved.endsAt - Date.now()) / 1000))
  }
  if (remaining <= 0) {
    // Интервал закончился без нас — переключаемся на следующий
    if (mode === 'focus') sessions = { ...sessions, count: sessions.count + 1 }
    mode = mode === 'focus' ? 'break' : 'focus'
    remaining = DURATIONS[mode]
  }
  return { mode, remaining, endsAt: null, sessions }
}

export default function Timer() {
  const [state, setState] = usePersistentState(STORAGE_KEYS.timer, createTimerState(), normalizeTimer)
  const { mode, remaining, endsAt, sessions } = state
  const running = endsAt !== null
  const total = DURATIONS[mode]
  const currentMode = MODES.find((m) => m.id === mode)

  // Тики считаем от реального времени (endsAt), а не декрементом — таймер не «уплывает»
  useEffect(() => {
    if (!running) return undefined
    const id = setInterval(() => {
      setState((s) => {
        if (s.endsAt === null) return s
        const left = Math.max(0, Math.ceil((s.endsAt - Date.now()) / 1000))
        return left === s.remaining ? s : { ...s, remaining: left }
      })
    }, 200)
    return () => clearInterval(id)
  }, [running, setState])

  // Конец отсчёта: сигнал, переключение режима, +1 сессия
  useEffect(() => {
    if (!running || remaining > 0) return
    const nextMode = mode === 'focus' ? 'break' : 'focus'
    setState((s) => {
      const today = normalizeSessions(s.sessions)
      return {
        mode: nextMode,
        remaining: DURATIONS[nextMode],
        endsAt: null,
        sessions: mode === 'focus' ? { ...today, count: today.count + 1 } : today,
      }
    })
    playChime()
  }, [running, remaining, mode, setState])

  const toggleRunning = () => {
    if (running) {
      setState((s) => ({ ...s, endsAt: null }))
      return
    }
    unlockAudio()
    setState((s) => {
      const seconds = s.remaining > 0 ? s.remaining : DURATIONS[s.mode]
      return { ...s, remaining: seconds, endsAt: Date.now() + seconds * 1000 }
    })
  }

  const reset = () => setState((s) => ({ ...s, remaining: DURATIONS[s.mode], endsAt: null }))

  const switchMode = (nextMode) => {
    if (nextMode === mode) return
    setState((s) => ({ ...s, mode: nextMode, remaining: DURATIONS[nextMode], endsAt: null }))
  }

  // Пробел — старт/пауза (когда фокус не в поле ввода или на кнопке).
  // useEffectEvent даёт обработчику всегда свежий toggleRunning без перевешивания слушателя
  const onSpaceToggle = useEffectEvent(toggleRunning)
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.code === 'Space' && event.target === document.body) {
        event.preventDefault()
        onSpaceToggle()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Оставшееся время — в заголовке вкладки браузера
  useEffect(() => {
    if (!running) {
      document.title = 'SquadHub'
      return undefined
    }
    document.title = `${formatTime(remaining)} · ${currentMode.label} — SquadHub`
    return () => {
      document.title = 'SquadHub'
    }
  }, [running, remaining, currentMode])

  const progress = remaining / total
  const status = running ? 'Идёт' : remaining === total ? 'Готов к старту' : 'Пауза'

  return (
    <Card>
      <CardHeader icon={Target} title="Таймер Помодоро" subtitle="25 минут фокуса — 5 минут перерыва" />

      {/* Переключатель режима */}
      <div className="mx-auto mb-6 flex w-fit rounded-full border border-line bg-surface-2 p-1">
        {MODES.map(({ id, label, minutes, icon: Icon }) => {
          const active = id === mode
          return (
            <button
              key={id}
              type="button"
              onClick={() => switchMode(id)}
              aria-pressed={active}
              className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 py-2 text-[13px] font-semibold transition-all duration-300 sm:flex-none sm:gap-2 sm:px-4 sm:text-sm ${focusRing} ${
                active ? 'bg-accent text-accent-fg shadow-[0_0_20px_-4px_var(--glow)]' : 'text-muted hover:text-fg'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              {label} · {minutes} мин
            </button>
          )
        })}
      </div>

      {/* Кольцо прогресса */}
      <div className="relative mx-auto h-[260px] w-[260px] sm:h-[320px] sm:w-[320px]">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="var(--line)" strokeWidth="4" />
          <circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
            className="drop-shadow-[0_0_8px_var(--glow)]"
            style={{
              transition: running
                ? 'stroke-dashoffset 1s linear, stroke 0.3s'
                : 'stroke-dashoffset 0.4s ease-out, stroke 0.3s',
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-7xl font-bold tabular-nums tracking-tight sm:text-8xl">
            {formatTime(remaining)}
          </span>
          <span className="mt-2 text-base font-semibold text-muted">
            {status} · {currentMode.label.toLowerCase()}
          </span>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Button size="lg" onClick={toggleRunning} className="min-w-[10.5rem]">
          {running ? (
            <>
              <Pause className="h-5 w-5" fill="currentColor" /> Пауза
            </>
          ) : (
            <>
              <Play className="h-5 w-5" fill="currentColor" /> Старт
            </>
          )}
        </Button>
        <Button size="lg" variant="ghost" onClick={reset}>
          <RotateCcw className="h-5 w-5" /> Сброс
        </Button>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-accent-text" />
          Сессий сегодня: <b className="text-fg">{sessions.count}</b>
        </span>
        <span className="hidden items-center gap-1.5 sm:inline-flex">
          <Keyboard className="h-4 w-4" /> Пробел — старт/пауза
        </span>
      </div>
    </Card>
  )
}
