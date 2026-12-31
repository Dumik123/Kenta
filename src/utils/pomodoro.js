/*
 * Логика таймера Помодоро: настройки, режимы и восстановление состояния.
 * Чистые функции без DOM — их гоняют тесты под Node.
 */
import { clamp, localDateKey } from './helpers.js'

export const DEFAULT_POMODORO = { focus: 25, shortBreak: 5, longBreak: 15, longEvery: 4 }

/** Готовые наборы «фокус / перерыв» для тех, кто не хочет выбирать по минутам */
export const POMODORO_PRESETS = [
  { id: 'classic', label: 'Классика', focus: 25, shortBreak: 5 },
  { id: 'deep', label: 'Глубокий', focus: 50, shortBreak: 10 },
  { id: 'short', label: 'Короткий', focus: 15, shortBreak: 3 },
  { id: 'marathon', label: 'Марафон', focus: 90, shortBreak: 20 },
]

/** Варианты для настроек — в минутах, кроме longEvery (каждая N-я сессия) */
export const FOCUS_OPTIONS = [5, 10, 15, 20, 25, 30, 40, 45, 50, 60, 75, 90]
export const SHORT_BREAK_OPTIONS = Array.from({ length: 30 }, (_, index) => index + 1)
export const LONG_BREAK_OPTIONS = [5, 10, 15, 20, 25, 30, 40, 45]
export const LONG_EVERY_OPTIONS = [2, 3, 4, 5, 6]

const OPTIONS = {
  focus: FOCUS_OPTIONS,
  shortBreak: SHORT_BREAK_OPTIONS,
  longBreak: LONG_BREAK_OPTIONS,
  longEvery: LONG_EVERY_OPTIONS,
}

/** Оставляет только допустимые значения настроек, остальное берёт из настроек по умолчанию */
export function sanitizePomodoro(value) {
  const source = value && typeof value === 'object' ? value : {}
  const result = {}
  for (const key of Object.keys(OPTIONS)) {
    const number = Number(source[key])
    result[key] = OPTIONS[key].includes(number) ? number : DEFAULT_POMODORO[key]
  }
  return result
}

/** Длительности режимов в секундах */
export function durationsSeconds(pomodoro) {
  return {
    focus: pomodoro.focus * 60,
    break: pomodoro.shortBreak * 60,
    longBreak: pomodoro.longBreak * 60,
  }
}

/**
 * Какой режим идёт после текущего. После фокуса — перерыв, причём каждая N-я завершённая сессия
 * даёт длинный; после любого перерыва — снова фокус.
 *
 * @param {string} mode — 'focus' | 'break' | 'longBreak'
 * @param {number} sessionsToday — сколько фокус-сессий завершено сегодня с учётом текущей
 */
export function nextMode(mode, sessionsToday, pomodoro) {
  if (mode !== 'focus') return 'focus'
  return sessionsToday > 0 && sessionsToday % pomodoro.longEvery === 0 ? 'longBreak' : 'break'
}

export function createTimerState(pomodoro) {
  return { mode: 'focus', remaining: durationsSeconds(pomodoro).focus, endsAt: null }
}

/**
 * Восстанавливает таймер после перезагрузки страницы.
 * Если таймер тикал, пока вкладка была закрыта, — досчитываем от момента завершения;
 * если интервал закончился без нас — переключаемся на следующий режим.
 *
 * @param {*} saved — сохранённое состояние
 * @param {object} pomodoro — настройки (длительности могли измениться с прошлого раза)
 * @param {number} sessionsToday — сколько фокус-сессий завершено сегодня — нужен для выбора длинного перерыва
 * @param {number} [now] — текущее время (для тестов)
 */
export function normalizeTimer(saved, pomodoro, sessionsToday, now = Date.now()) {
  const durations = durationsSeconds(pomodoro)
  if (!saved || typeof saved !== 'object' || !(saved.mode in durations)) return createTimerState(pomodoro)

  let { mode } = saved
  let remaining = clamp(Number(saved.remaining) || durations[mode], 0, durations[mode])
  if (saved.endsAt !== null && saved.endsAt !== undefined) {
    remaining = Math.max(0, Math.ceil((Number(saved.endsAt) - now) / 1000))
  }
  if (remaining <= 0) {
    mode = nextMode(mode, sessionsToday, pomodoro)
    remaining = durations[mode]
  }
  return { mode, remaining, endsAt: null }
}

/**
 * Фокус-сессия завершилась, пока вкладка была закрыта: таймер остался в режиме фокуса
 * с моментом завершения в прошлом. Такие сессии статистика не видела — возвращаем дату и минуты,
 * чтобы их туда досчитать, или null.
 */
export function missedFocusSession(saved, pomodoro, now = Date.now()) {
  if (!saved || saved.mode !== 'focus' || saved.endsAt === null || saved.endsAt === undefined) return null
  const endsAt = Number(saved.endsAt)
  if (!Number.isFinite(endsAt) || endsAt > now) return null
  return { dateKey: localDateKey(new Date(endsAt)), minutes: pomodoro.focus }
}
