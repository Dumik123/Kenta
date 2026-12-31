import assert from 'node:assert/strict'
import test from 'node:test'
import { currentLineIndex, parseLyrics } from './lrc.js'
import { formatClock, pluralRu } from './helpers.js'

test('LRC: метки времени, несколько меток в строке, сортировка и метаданные', () => {
  const text = '[ar:Артист]\n[ti:Песня]\n[00:10.50] Вторая\n[00:01.00] Первая\n[00:20][00:40] Повтор'
  const { synced, lines } = parseLyrics(text)
  assert.equal(synced, true)
  assert.deepEqual(lines, [
    { time: 1, text: 'Первая' },
    { time: 10.5, text: 'Вторая' },
    { time: 20, text: 'Повтор' },
    { time: 40, text: 'Повтор' },
  ])
})

test('LRC: дробная часть в 2 знака и pos-метки в сотых', () => {
  const { lines } = parseLyrics('[01:02.25] Строка')
  assert.equal(lines[0].time, 62.25)
})

test('обычный текст без меток — не синхронизированный', () => {
  const { synced, lines } = parseLyrics('Первая строка\n\nВторая строка')
  assert.equal(synced, false)
  assert.deepEqual(lines, [
    { time: null, text: 'Первая строка' },
    { time: null, text: 'Вторая строка' },
  ])
})

test('пустой текст', () => {
  assert.deepEqual(parseLyrics(''), { synced: false, lines: [] })
  assert.deepEqual(parseLyrics('   \n '), { synced: false, lines: [] })
})

test('currentLineIndex находит текущую строку', () => {
  const lines = [
    { time: 0, text: 'a' },
    { time: 5, text: 'b' },
    { time: 12, text: 'c' },
  ]
  assert.equal(currentLineIndex(lines, 0), 0)
  assert.equal(currentLineIndex(lines, 4.9), 0)
  assert.equal(currentLineIndex(lines, 5), 1)
  assert.equal(currentLineIndex(lines, 11.9), 1)
  assert.equal(currentLineIndex(lines, 100), 2)
  assert.equal(currentLineIndex([], 10), -1)
})

test('pluralRu: русские формы', () => {
  const forms = ['минута', 'минуты', 'минут']
  assert.equal(pluralRu(1, forms), 'минута')
  assert.equal(pluralRu(2, forms), 'минуты')
  assert.equal(pluralRu(5, forms), 'минут')
  assert.equal(pluralRu(11, forms), 'минут')
  assert.equal(pluralRu(21, forms), 'минута')
  assert.equal(pluralRu(22, forms), 'минуты')
  assert.equal(pluralRu(100, forms), 'минут')
})

test('formatClock', () => {
  assert.equal(formatClock(0), '0:00')
  assert.equal(formatClock(65), '1:05')
  assert.equal(formatClock(600.9), '10:00')
  assert.equal(formatClock(-5), '0:00')
  assert.equal(formatClock(NaN), '0:00')
})
