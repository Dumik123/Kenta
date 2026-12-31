import assert from 'node:assert/strict'
import test from 'node:test'
import { BACKUP_VERSION, buildBackup, describeBackup, parseBackup } from './backup.js'

const values = {
  members: [{ id: 'a', name: 'Анна' }],
  expenses: [{ id: 'e', payerId: 'a', amount: 100, description: '', participantIds: ['a'] }],
  theme: 'dark',
  tasks: [],
  unknownKey: { junk: true },
}

test('buildBackup → parseBackup: круговой проход', () => {
  const backup = buildBackup(values, 1_700_000_000_000)
  assert.equal(backup.app, 'squadhub')
  assert.equal(backup.version, BACKUP_VERSION)
  assert.equal(backup.exportedAt, 1_700_000_000_000)
  assert.equal('unknownKey' in backup.data, false, 'неизвестные ключи в копию не попадают')

  const parsed = parseBackup(JSON.stringify(backup))
  assert.equal(parsed.ok, true)
  assert.deepEqual(parsed.data.members, values.members)
  assert.deepEqual(parsed.data.theme, 'dark')
  assert.equal('unknownKey' in parsed.data, false)
  assert.deepEqual(parsed.counts, { members: 1, expenses: 1, theme: 1, tasks: 0 })
})

test('parseBackup: не JSON — внятная ошибка', () => {
  assert.deepEqual(parseBackup('привет'), { ok: false, error: 'Это не JSON-файл' })
  assert.deepEqual(parseBackup(''), { ok: false, error: 'Это не JSON-файл' })
})

test('parseBackup: чужой файл или не та структура', () => {
  assert.equal(parseBackup('[1,2]').ok, false)
  assert.equal(parseBackup('null').ok, false)
  assert.equal(parseBackup(JSON.stringify({ app: 'other', version: 1, data: {} })).ok, false)
  assert.equal(parseBackup(JSON.stringify({ app: 'squadhub', version: 1 })).ok, false)
  assert.equal(parseBackup(JSON.stringify({ app: 'squadhub', version: 1, data: null })).ok, false)
})

test('parseBackup: версия новее поддерживаемой не принимается', () => {
  const parsed = parseBackup(JSON.stringify({ app: 'squadhub', version: 2, data: {} }))
  assert.equal(parsed.ok, false)
  assert.match(parsed.error, /2/)
  assert.match(parseBackup(JSON.stringify({ app: 'squadhub', data: {} })).error, /неизвестна/)
})

test('parseBackup: неизвестные ключи игнорируются, undefined не попадает в данные', () => {
  const parsed = parseBackup(
    JSON.stringify({ app: 'squadhub', version: 1, data: { theme: 'neon', hack: 'x', nothing: undefined } }),
  )
  assert.deepEqual(parsed.data, { theme: 'neon' })
  assert.deepEqual(parsed.counts, { theme: 1 })
})

test('buildBackup: null и undefined не записываются', () => {
  const backup = buildBackup({ theme: null, accent: undefined, tasks: [1, 2] })
  assert.deepEqual(Object.keys(backup.data), ['tasks'])
})

test('describeBackup: по-русски и с правильными окончаниями', () => {
  assert.equal(
    describeBackup({ tasks: 1, members: 2, expenses: 5, theme: 'dark', timer: {} }),
    '1 задача · 2 участника · 5 чеков · настройки',
  )
  assert.equal(describeBackup({ tasks: 21, customThemes: 1 }), '21 задача · 1 своя тема')
  assert.equal(describeBackup({ tasks: 3, customThemes: 3 }), '3 задачи · 3 свои темы')
  assert.equal(describeBackup({ tasks: 5, customThemes: 5 }), '5 задач · 5 своих тем')
  assert.equal(describeBackup({ tab: 'focus' }), 'пустая копия', 'вкладка — не данные')
  assert.equal(describeBackup({}), 'пустая копия')
})
