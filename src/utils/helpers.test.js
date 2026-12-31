import assert from 'node:assert/strict'
import test from 'node:test'
import { formatMinutes, localDateKey, pluralRu, splitLinks } from './helpers.js'

test('splitLinks: несколько ссылок с новых строк и через пробел, без пустых и повторов', () => {
  assert.deepEqual(splitLinks('https://a.com/1\n  https://b.com/2 https://a.com/1\n\n'), [
    'https://a.com/1',
    'https://b.com/2',
  ])
  assert.deepEqual(splitLinks(''), [])
  assert.deepEqual(splitLinks(null), [])
})

const MINUTE = ['минута', 'минуты', 'минут']

test('pluralRu: русские окончания', () => {
  assert.equal(pluralRu(1, MINUTE), 'минута')
  assert.equal(pluralRu(2, MINUTE), 'минуты')
  assert.equal(pluralRu(5, MINUTE), 'минут')
  assert.equal(pluralRu(11, MINUTE), 'минут')
  assert.equal(pluralRu(21, MINUTE), 'минута')
  assert.equal(pluralRu(22, MINUTE), 'минуты')
  assert.equal(pluralRu(14, MINUTE), 'минут')
  assert.equal(pluralRu(0, MINUTE), 'минут')
})

test('formatMinutes: минуты и часы', () => {
  assert.equal(formatMinutes(45), '45 мин')
  assert.equal(formatMinutes(90), '1 ч 30 мин')
  assert.equal(formatMinutes(120), '2 ч')
  assert.equal(formatMinutes(0), '0 мин')
  assert.equal(formatMinutes(-5), '0 мин')
})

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
