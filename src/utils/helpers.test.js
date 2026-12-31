import assert from 'node:assert/strict'
import test from 'node:test'
import { localDateKey } from './helpers.js'

test('localDateKey: дата по местному времени, с ведущими нулями', () => {
  assert.equal(localDateKey(new Date(2026, 2, 9, 12, 0)), '2026-03-09')
})

test('localDateKey: 23:59 — ещё сегодня, 00:00 — уже завтра', () => {
  assert.equal(localDateKey(new Date(2026, 11, 31, 23, 59)), '2026-12-31')
  assert.equal(localDateKey(new Date(2027, 0, 1, 0, 0)), '2027-01-01')
})

test('localDateKey: без аргумента — текущий день', () => {
  const now = new Date()
  const expected = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part, index) => (index === 0 ? String(part) : String(part).padStart(2, '0')))
    .join('-')
  assert.equal(localDateKey(), expected)
})
