import { useEffect, useRef } from 'react'
import { Coffee, Keyboard, Pause, Play, RotateCcw, Settings2, Sparkles, Target } from 'lucide-react'
import { usePersistentState } from '../hooks/usePersistentState'
import { playChime, unlockAudio } from '../utils/audio'
import { clamp, formatTime, plural } from '../utils/helpers'
import { STORAGE_KEYS } from '../utils/storage'
import { Button, Card, CardHeader, focusRing } from './ui'

export const DEFAULT_DURATIONS = { focus: 25, break: 5 }

const DEFAULT_SECONDS = { focus: DEFAULT_DURATIONS.focus * 60, break: DEFAULT_DURATIONS.break * 60 }

const MODES = [
  { id: 'focus', label: 'Фокус', icon: Target },
  { id: 'break', label: 'Перерыв', icon: Coffee },
]

const MINUTE_FORMS = ['минута', 'минуты', 'минут']
const RADIUS = 46
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

const todayKey = () => new Date().toISOString().slice(0, 10)

/** Счётчик завершённых сессий за сегодня */
function normalizeSessions(sessions) {
  if (sessions && sessions.date === todayKey() && Number.isFinite(sessions.count)) return sessions
  return { date: todayKey(), count: 0 }
}

function createTimerState(mode = 'focus', seconds = DEFAULT_SECONDS[mode]) {
  return { mode, total: seconds, remaining: seconds, endsAt: null, sessions: normalizeSessions(null) }
}

/** Восстанавливает таймер после перезагрузки страницы */
function normalizeTimer(saved) {
  if (!saved || typeof saved !== 'object' || !(saved.mode in DEFAULT_SECONDS)) return createTimerState()
  let { mode } = saved
  // total — длительность сессии на момент её запуска (настройки могли уже измениться)
  let total = Number(saved.total) > 0 ? Number(saved.total) : DEFAULT_SECONDS[mode]
  let remaining = clamp(Number(saved.remaining) || total, 0, total)
  let sessions = normalizeSessions(saved.sessions)

  if (saved.endsAt !== null && saved.endsAt !== undefined) {
    if (saved.endsAt > Date.now()) {
      // Таймер ещё идёт (запущен, например, в другой вкладке) — не сбиваем его
      return { mode, total, remaining: Math.ceil((saved.endsAt - Date.now()) / 1000), endsAt: saved.endsAt, sessions }
    }
    // Таймер тикал, пока вкладка была закрыта — и закончился без нас
    remaining = 0
  }
  if (remaining <= 0) {
    // Интервал закончился без нас — переключаемся на следующий
    if (mode === 'focus') sessions = { ...sessions, count: sessions.count + 1 }
    mode = mode === 'focus' ? 'break' : 'focus'
    total = DEFAULT_SECONDS[mode]
    remaining = total
  }
  return { mode, total, remaining, endsAt: null, sessions }
}

/**
 * Таймер Помодоро.
 * @param {{ focus: number, break: number }} durations — длительности в минутах из настроек
 */
export default function Timer({ durations, onOpenSettings }) {
  const [state, setState] = usePersistentState(STORAGE_KEYS.timer, createTimerState(), normalizeTimer)
  const { mode, total, remaining, endsAt, sessions } = state
  const running = endsAt !== null
  const currentMode = MODES.find((m) => m.id === mode)
  const seconds = { focus: durations.focus * 60, break: durations.break * 60 }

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
        total: seconds[nextMode],
        remaining: seconds[nextMode],
        endsAt: null,
        sessions: mode === 'focus' ? { ...today, count: today.count + 1 } : today,
      }
    })
    playChime()
  }, [running, remaining, mode, setState])

  // Настройки длительности изменились: если таймер сейчас не идёт, показываем новое время.
  // Идущую сессию не трогаем — она закончится по своему расписанию
  useEffect(() => {
    setState((s) => {
      const target = seconds[s.mode]
      if (s.endsAt !== null || s.total === target) return s
      return { ...s, total: target, remaining: target }
    })
  }, [durations, setState])

  const toggleRunning = () => {
    if (running) {
      setState((s) => ({ ...s, endsAt: null }))
      return
    }
    unlockAudio()
    setState((s) => {
      const left = s.remaining > 0 ? s.remaining : s.total
      return { ...s, remaining: left, endsAt: Date.now() + left * 1000 }
    })
  }

  const reset = () => setState((s) => ({ ...s, total: seconds[s.mode], remaining: seconds[s.mode], endsAt: null }))

  const switchMode = (nextMode) => {
    if (nextMode === mode) return
    setState((s) => ({ ...s, mode: nextMode, total: seconds[nextMode], remaining: seconds[nextMode], endsAt: null }))
  }

  // Пробел — старт/пауза (когда фокус не в поле ввода или на кнопке)
  const toggleRef = useRef(toggleRunning)
  toggleRef.current = toggleRunning
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.code === 'Space' && event.target === document.body) {
        event.preventDefault()
        toggleRef.current()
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
      <CardHeader
        icon={Target}
        title="Таймер Помодоро"
        subtitle={`${durations.focus} ${plural(durations.focus, MINUTE_FORMS)} фокуса — ${durations.break} ${plural(durations.break, MINUTE_FORMS)} перерыва`}
        aside={
          onOpenSettings && (
            <Button size="sm" variant="ghost" onClick={onOpenSettings} aria-label="Настроить длительность">
              <Settings2 className="h-4 w-4" />
              <span className="hidden sm:inline">Свое время</span>
            </Button>
          )
        }
      />

      {/* Переключатель режима */}
      <div className="mx-auto mb-6 flex w-fit rounded-full border border-line bg-surface-2 p-1">
        {MODES.map(({ id, label, icon: Icon }) => {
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
              {label} · {durations[id]} мин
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
