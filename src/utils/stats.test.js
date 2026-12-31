import assert from 'node:assert/strict'
import test from 'node:test'
import { KEEP_DAYS, dayStats, lastDays, recordFocus, sanitizeStats, shiftDate, streak, totals } from './stats.js'
import { localDateKey } from './helpers.js'

const TODAY = '2026-12-31'
const key = (year, month, day) => localDateKey(new Date(year, month - 1, day, 12, 0))

test('sanitizeStats: мусор выбрасывает, числа приводит, пустые дни пропускает', () => {
  assert.deepEqual(sanitizeStats(null), {})
  assert.deepEqual(sanitizeStats([]), {})
  assert.deepEqual(sanitizeStats('nope'), {})
  assert.deepEqual(
    sanitizeStats({
      '2026-12-31': { sessions: 2, minutes: 50 },
      '2026-12-30': { sessions: '3', minutes: '70.9' },
      '2026-12-29': { sessions: -1, minutes: -5 },
      '2026-12-28': { sessions: 0, minutes: 0 },
      'not-a-date': { sessions: 1, minutes: 25 },
      '2026-12-27': 'nope',
    }),
    { '2026-12-31': { sessions: 2, minutes: 50 }, '2026-12-30': { sessions: 3, minutes: 70 } },
  )
})

test('recordFocus: копит сессии и минуты за день, не трогая исходный объект', () => {
  const first = recordFocus({}, TODAY, 25)
  assert.deepEqual(first, { [TODAY]: { sessions: 1, minutes: 25 } })
  const second = recordFocus(first, TODAY, 25)
  assert.deepEqual(second, { [TODAY]: { sessions: 2, minutes: 50 } })
  assert.deepEqual(first, { [TODAY]: { sessions: 1, minutes: 25 } })
  const several = recordFocus(second, key(2026, 12, 30), 25, 3)
  assert.deepEqual(several['2026-12-30'], { sessions: 3, minutes: 75 })
})

test('recordFocus: держит не больше KEEP_DAYS дней — самые старые уходят', () => {
  let stats = {}
  for (let offset = 0; offset < KEEP_DAYS + 10; offset++) {
    stats = recordFocus(stats, localDateKey(shiftDate(new Date(2026, 11, 31, 12), offset - KEEP_DAYS - 9)), 25)
  }
  const keys = Object.keys(stats).sort()
  assert.equal(keys.length, KEEP_DAYS)
  assert.equal(keys[keys.length - 1], TODAY)
})

test('dayStats и totals: пустая статистика даёт нули', () => {
  assert.deepEqual(dayStats({}, TODAY), { sessions: 0, minutes: 0 })
  assert.deepEqual(totals({}), { sessions: 0, minutes: 0 })
  assert.deepEqual(totals({ a: { sessions: 2, minutes: 50 }, b: { sessions: 1, minutes: 25 } }), {
    sessions: 3,
    minutes: 75,
  })
})

test('shiftDate: календарные дни, а не 24 часа (переход через месяц и год)', () => {
  assert.equal(localDateKey(shiftDate(new Date(2027, 0, 1, 12), -1)), '2026-12-31')
  assert.equal(localDateKey(shiftDate(new Date(2026, 2, 1, 12), -1)), '2026-02-28')
  assert.equal(localDateKey(shiftDate(new Date(2026, 11, 31, 12), 1)), '2027-01-01')
})

test('streak: серия дней подряд, заканчивающаяся сегодня или вчера', () => {
  const days = (offsets) =>
    Object.fromEntries(offsets.map((offset) => [key(2026, 12, 31 - offset), { sessions: 1, minutes: 25 }]))
  assert.equal(streak({}, TODAY), 0)
  assert.equal(streak(days([0]), TODAY), 1)
  assert.equal(streak(days([0, 1, 2]), TODAY), 3)
  assert.equal(streak(days([1, 2, 3]), TODAY), 3) // сегодня ещё не занимались — серия жива
  assert.equal(streak(days([2, 3, 4]), TODAY), 0) // пропущен вчерашний день — серия сорвана
  assert.equal(streak(days([1]), TODAY), 1)
})

test('lastDays: семь дней от старых к новым, сегодняшний — последний', () => {
  const stats = { [TODAY]: { sessions: 2, minutes: 50 }, [key(2026, 12, 25)]: { sessions: 1, minutes: 25 } }
  const days = lastDays(stats, TODAY)
  assert.equal(days.length, 7)
  assert.deepEqual(
    days.map((day) => day.key),
    ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'],
  )
  assert.deepEqual(days[6], { key: TODAY, date: new Date(2026, 11, 31), isToday: true, sessions: 2, minutes: 50 })
  assert.deepEqual(days[0].sessions, 1)
  assert.equal(days[3].isToday, false)
  assert.deepEqual(days[3].sessions, 0)
  assert.equal(lastDays({}, TODAY, 3).length, 3)
})
