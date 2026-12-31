import { useEffect, useEffectEvent, useMemo } from 'react'
import { Coffee, Keyboard, Pause, Play, RotateCcw, Settings2, SkipForward, Sparkles, Target } from 'lucide-react'
import { usePersistentState } from '../hooks/usePersistentState'
import { playChime, unlockAudio } from '../utils/audio'
import { formatTime, localDateKey, pluralRu } from '../utils/helpers'
import { notifyEnd } from '../utils/notifications'
import { createTimerState, durationsSeconds, nextMode, normalizeTimer } from '../utils/pomodoro'
import { dayStats } from '../utils/stats'
import { STORAGE_KEYS } from '../utils/storage'
import { focusRing } from './styles'
import { Button, Card, CardHeader } from './ui'

const RADIUS = 46
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

const MINUTE = ['минута', 'минуты', 'минут']

/** Режимы, между которыми можно переключаться вручную; длинный перерыв включается сам */
const SWITCH_MODES = [
  { id: 'focus', label: 'Фокус', icon: Target },
  { id: 'break', label: 'Перерыв', icon: Coffee },
]

const MODE_LABELS = { focus: 'Фокус', break: 'Перерыв', longBreak: 'Длинный перерыв' }

/**
 * Таймер Помодоро. Тикает от реального времени (endsAt), а не декрементом, поэтому не «уплывает»
 * и корректно восстанавливается после перезагрузки.
 */
export default function Timer({ pomodoro, stats, notify, onFocusCompleted, onTimerActivity, onOpenSettings }) {
  const durations = useMemo(() => durationsSeconds(pomodoro), [pomodoro])
  const todayKey = localDateKey()
  const todaySessions = dayStats(stats, todayKey).sessions

  const [state, setState] = usePersistentState(STORAGE_KEYS.timer, createTimerState(pomodoro), (saved) =>
    normalizeTimer(saved, pomodoro, todaySessions),
  )

  const { mode, remaining, endsAt } = state
  const running = endsAt !== null
  const total = durations[mode]
  // Если длительность уменьшили в настройках, пока таймер шёл, показываем не больше нового значения
  const shown = Math.min(remaining, total)
  const modeLabel = MODE_LABELS[mode]

  // Сообщаем наверх, когда таймер запустился, встал на паузу или сменил режим: это нужно друзьям в комнате
  useEffect(() => {
    onTimerActivity?.({ mode, endsAt })
  }, [mode, endsAt, onTimerActivity])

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

  // Конец отсчёта: сигнал, уведомление, +1 сессия в статистике, переключение режима
  useEffect(() => {
    if (!running || remaining > 0) return
    const focusDone = mode === 'focus'
    if (focusDone) onFocusCompleted(todayKey, pomodoro.focus)
    if (notify) {
      notifyEnd(focusDone ? 'Фокус окончен' : 'Перерыв окончен', focusDone ? 'Пора отдохнуть' : 'Возвращаемся к фокусу')
    }
    const next = nextMode(mode, focusDone ? todaySessions + 1 : 0, pomodoro)
    setState({ mode: next, remaining: durations[next], endsAt: null })
    playChime()
  }, [running, remaining, mode, notify, onFocusCompleted, todayKey, todaySessions, pomodoro, durations, setState])

  const goTo = (next) => setState({ mode: next, remaining: durations[next], endsAt: null })

  const toggleRunning = () => {
    if (running) {
      setState((s) => ({ ...s, endsAt: null }))
      return
    }
    unlockAudio()
    setState((s) => {
      const seconds = s.remaining > 0 ? s.remaining : durations[s.mode]
      return { ...s, remaining: seconds, endsAt: Date.now() + seconds * 1000 }
    })
  }

  const reset = () => setState((s) => ({ ...s, remaining: durations[s.mode], endsAt: null }))

  // Пропущенный фокус в статистику не попадает — сессия не была завершена
  const skip = () => goTo(nextMode(mode, todaySessions, pomodoro))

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
    document.title = `${formatTime(shown)} · ${modeLabel} — SquadHub`
    return () => {
      document.title = 'SquadHub'
    }
  }, [running, shown, modeLabel])

  const progress = shown / total
  const status = running ? 'Идёт' : shown === total ? 'Готов к старту' : 'Пауза'

  return (
    <Card>
      <CardHeader
        icon={Target}
        title="Таймер Помодоро"
        subtitle={`${pomodoro.focus} ${pluralRu(pomodoro.focus, MINUTE)} фокуса — ${pomodoro.shortBreak} ${pluralRu(pomodoro.shortBreak, MINUTE)} перерыва`}
        aside={
          onOpenSettings && (
            <Button size="sm" variant="ghost" onClick={onOpenSettings} aria-label="Настроить длительность">
              <Settings2 className="h-4 w-4" />
              <span className="hidden sm:inline">Настроить</span>
            </Button>
          )
        }
      />

      {/* Переключатель режима */}
      <div className="mx-auto mb-6 flex w-fit rounded-full border border-line bg-surface-2 p-1">
        {SWITCH_MODES.map(({ id, label, icon: Icon }) => {
          // Длинный перерыв — тот же «Перерыв», только подольше
          const active = mode === id || (id === 'break' && mode === 'longBreak')
          const minutes = id === 'focus' ? pomodoro.focus : pomodoro.shortBreak
          return (
            <button
              key={id}
              type="button"
              onClick={() => !active && goTo(id)}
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
            {formatTime(shown)}
          </span>
          <span className="mt-2 text-base font-semibold text-muted">
            {status} · {modeLabel.toLowerCase()}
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
        <Button size="lg" variant="ghost" onClick={skip} title="Закончить интервал и перейти к следующему режиму">
          <SkipForward className="h-5 w-5" /> Пропустить
        </Button>
        <Button size="lg" variant="ghost" onClick={reset}>
          <RotateCcw className="h-5 w-5" /> Сброс
        </Button>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-accent-text" />
          Сессий сегодня: <b className="text-fg">{todaySessions}</b>
        </span>
        <span className="hidden items-center gap-1.5 md:inline-flex">
          <Coffee className="h-4 w-4" /> Длинный перерыв — каждая {pomodoro.longEvery}-я сессия
        </span>
        <span className="hidden items-center gap-1.5 sm:inline-flex">
          <Keyboard className="h-4 w-4" /> Пробел — старт/пауза
        </span>
      </div>
    </Card>
  )
}
