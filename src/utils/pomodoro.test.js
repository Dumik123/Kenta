import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEFAULT_POMODORO,
  createTimerState,
  durationsSeconds,
  missedFocusSession,
  nextMode,
  normalizeTimer,
  sanitizePomodoro,
} from './pomodoro.js'

const P = DEFAULT_POMODORO
const T0 = Date.UTC(2026, 11, 31, 12, 0, 0) // произвольная точка «сейчас» для тестов

test('sanitizePomodoro: допустимые значения остаются, мусор заменяется настройками по умолчанию', () => {
  assert.deepEqual(sanitizePomodoro({ focus: 50, shortBreak: 10, longBreak: 30, longEvery: 3 }), {
    focus: 50,
    shortBreak: 10,
    longBreak: 30,
    longEvery: 3,
  })
  assert.deepEqual(sanitizePomodoro(null), P)
  assert.deepEqual(sanitizePomodoro('nope'), P)
  assert.deepEqual(sanitizePomodoro({ focus: 7, shortBreak: 0, longBreak: 100, longEvery: '4' }), {
    focus: 25,
    shortBreak: 5,
    longBreak: 15,
    longEvery: 4, // строка '4' приводится к числу и проходит
  })
  assert.deepEqual(sanitizePomodoro({ focus: '25' }), { focus: 25, shortBreak: 5, longBreak: 15, longEvery: 4 })
})

test('durationsSeconds: минуты → секунды', () => {
  assert.deepEqual(durationsSeconds(P), { focus: 1500, break: 300, longBreak: 900 })
})

test('nextMode: после фокуса — перерыв, каждая longEvery-я сессия — длинный, после перерыва — фокус', () => {
  assert.equal(nextMode('focus', 1, P), 'break')
  assert.equal(nextMode('focus', 3, P), 'break')
  assert.equal(nextMode('focus', 4, P), 'longBreak')
  assert.equal(nextMode('focus', 8, P), 'longBreak')
  assert.equal(nextMode('focus', 0, P), 'break') // ноль сессий — не повод для длинного
  assert.equal(nextMode('break', 4, P), 'focus')
  assert.equal(nextMode('longBreak', 4, P), 'focus')
  assert.equal(nextMode('focus', 3, { ...P, longEvery: 3 }), 'longBreak')
})

test('createTimerState: фокус на полную длительность', () => {
  assert.deepEqual(createTimerState(P), { mode: 'focus', remaining: 1500, endsAt: null })
})

test('normalizeTimer: мусор и незнакомый режим — новый таймер', () => {
  assert.deepEqual(normalizeTimer(null, P, 0, T0), createTimerState(P))
  assert.deepEqual(normalizeTimer('nope', P, 0, T0), createTimerState(P))
  assert.deepEqual(normalizeTimer({ mode: 'siesta', remaining: 100 }, P, 0, T0), createTimerState(P))
})

test('normalizeTimer: таймер тикал, пока вкладка была закрыта, — досчитываем от момента завершения', () => {
  const saved = { mode: 'focus', remaining: 1500, endsAt: T0 + 10 * 60 * 1000 }
  assert.deepEqual(normalizeTimer(saved, P, 0, T0), { mode: 'focus', remaining: 600, endsAt: null })
})

test('normalizeTimer: интервал закончился без нас — переключаемся на следующий режим', () => {
  const finishedFocus = { mode: 'focus', remaining: 1500, endsAt: T0 - 1000 }
  assert.deepEqual(normalizeTimer(finishedFocus, P, 1, T0), { mode: 'break', remaining: 300, endsAt: null })
  // четвёртая сессия за день — длинный перерыв
  assert.deepEqual(normalizeTimer(finishedFocus, P, 4, T0), { mode: 'longBreak', remaining: 900, endsAt: null })
  const finishedBreak = { mode: 'break', remaining: 300, endsAt: T0 - 1000 }
  assert.deepEqual(normalizeTimer(finishedBreak, P, 4, T0), { mode: 'focus', remaining: 1500, endsAt: null })
})

test('normalizeTimer: длительности уменьшили в настройках — остаток не больше нового значения', () => {
  const saved = { mode: 'focus', remaining: 1500, endsAt: null }
  const shorter = { ...P, focus: 15 }
  assert.deepEqual(normalizeTimer(saved, shorter, 0, T0), { mode: 'focus', remaining: 900, endsAt: null })
})

test('missedFocusSession: фокус завершился в прошлом — даём дату завершения и минуты', () => {
  const endsAt = new Date(2026, 11, 30, 23, 50).getTime()
  assert.deepEqual(missedFocusSession({ mode: 'focus', endsAt }, P, endsAt + 60_000), {
    dateKey: '2026-12-30',
    minutes: 25,
  })
})

test('missedFocusSession: не фокус, ещё не закончился или без endsAt — null', () => {
  assert.equal(missedFocusSession({ mode: 'break', endsAt: T0 - 1000 }, P, T0), null)
  assert.equal(missedFocusSession({ mode: 'focus', endsAt: T0 + 1000 }, P, T0), null)
  assert.equal(missedFocusSession({ mode: 'focus', endsAt: null }, P, T0), null)
  assert.equal(missedFocusSession({ mode: 'focus' }, P, T0), null)
  assert.equal(missedFocusSession(null, P, T0), null)
})
