/*
 * Статистика фокус-сессий по дням: { '2026-12-31': { sessions: 3, minutes: 75 } }.
 * Чистые функции без DOM — их гоняют тесты под Node.
 */
import { localDateKey } from './helpers.js'

/** Сколько дней истории держим в localStorage */
export const KEEP_DAYS = 400

const EMPTY_DAY = { sessions: 0, minutes: 0 }

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** Убирает мусор из сохранённой статистики */
export function sanitizeStats(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const result = {}
  for (const [key, day] of Object.entries(value)) {
    if (!DAY_PATTERN.test(key) || !day || typeof day !== 'object') continue
    const sessions = Math.max(0, Math.trunc(Number(day.sessions) || 0))
    const minutes = Math.max(0, Math.trunc(Number(day.minutes) || 0))
    if (sessions === 0 && minutes === 0) continue
    result[key] = { sessions, minutes }
  }
  return result
}

const prune = (stats) => {
  const keys = Object.keys(stats).sort()
  if (keys.length <= KEEP_DAYS) return stats
  const cutoff = keys[keys.length - KEEP_DAYS]
  return Object.fromEntries(Object.entries(stats).filter(([key]) => key >= cutoff))
}

/** Добавляет к дню завершённые сессии: sessions штук по minutes минут каждая */
export function recordFocus(stats, dateKey, minutes, sessions = 1) {
  const day = stats[dateKey] ?? EMPTY_DAY
  return prune({
    ...stats,
    [dateKey]: { sessions: day.sessions + sessions, minutes: day.minutes + minutes * sessions },
  })
}

export function dayStats(stats, dateKey) {
  return stats[dateKey] ?? EMPTY_DAY
}

/** Суммарно сессий и минут за всё время */
export function totals(stats) {
  return Object.values(stats).reduce(
    (acc, day) => ({ sessions: acc.sessions + day.sessions, minutes: acc.minutes + day.minutes }),
    { sessions: 0, minutes: 0 },
  )
}

/** Дата за N дней до указанной (по местному календарю) */
export function shiftDate(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

/**
 * Серия: сколько дней подряд с хотя бы одной сессией, заканчивая сегодня или вчера
 * (вчерашняя серия ещё не прожита — сегодня можно её продолжить).
 */
export function streak(stats, todayKey) {
  const [year, month, day] = todayKey.split('-').map(Number)
  let cursor = new Date(year, month - 1, day)
  if (dayStats(stats, todayKey).sessions === 0) cursor = shiftDate(cursor, -1)
  let count = 0
  while (dayStats(stats, localDateKey(cursor)).sessions > 0) {
    count++
    cursor = shiftDate(cursor, -1)
  }
  return count
}

/** Последние N дней (включая сегодня) от старых к новым */
export function lastDays(stats, todayKey, count = 7) {
  const [year, month, day] = todayKey.split('-').map(Number)
  const today = new Date(year, month - 1, day)
  return Array.from({ length: count }, (_, index) => {
    const date = shiftDate(today, index - count + 1)
    const key = localDateKey(date)
    return { key, date, isToday: index === count - 1, ...dayStats(stats, key) }
  })
}
