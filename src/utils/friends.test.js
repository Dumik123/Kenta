import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addTombstones,
  createTombstones,
  describeRoomError,
  formatRoomCode,
  generateRoomCode,
  inviteCode,
  inviteHash,
  inviteUrl,
  makePresence,
  mergeSplits,
  normalizeRoomCode,
  presenceStatus,
  rankFriends,
  sanitizeName,
  sanitizePresence,
  sanitizeSplit,
  sanitizeTombstones,
} from './friends.js'

const member = (id, name) => ({ id, name })
const expense = (id, payerId, participantIds, extra = {}) => ({
  id,
  payerId,
  amount: 100,
  description: '',
  participantIds,
  createdAt: 1,
  ...extra,
})
const splitOf = (members, expenses, tombstones = createTombstones()) => ({ members, expenses, tombstones })

test('код комнаты: 8 знаков без спорных букв, форматирование и нормализация', () => {
  const code = generateRoomCode(() => 0)
  assert.equal(code, 'AAAAAAAA')
  assert.equal(formatRoomCode(code), 'AAAA-AAAA')
  assert.ok(
    generateRoomCode()
      .split('')
      .every((char) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'.includes(char)),
  )

  assert.equal(normalizeRoomCode(' abcd-efgh '), 'ABCDEFGH')
  assert.equal(normalizeRoomCode('ABCD_EFGH'), 'ABCDEFGH')
  assert.equal(normalizeRoomCode('abc'), null, 'короткий')
  assert.equal(normalizeRoomCode('ABCD EFGH IJKL'), null, 'длинный')
  assert.equal(normalizeRoomCode('ABCD-ef0h'), null, 'ноль не входит в алфавит')
  assert.equal(normalizeRoomCode(null), null)
  assert.equal(normalizeRoomCode(12345678), null)
})

test('приглашение: хеш → код и обратно, чужой хеш не подходит', () => {
  assert.equal(inviteHash('ABCDEFGH'), '#room=ABCDEFGH')
  assert.equal(inviteCode('#room=abcd-efgh'), 'ABCDEFGH')
  assert.equal(inviteCode('#room=short'), null)
  assert.equal(inviteCode('#split=abc'), null)
  assert.equal(inviteCode(''), null)
  assert.equal(inviteUrl('https://squad.example', '/app/', 'ABCDEFGH'), 'https://squad.example/app/#room=ABCDEFGH')
})

test('имя: обрезаем пробелы и длину, мусор — пустая строка', () => {
  assert.equal(sanitizeName('  Аня   Петрова  '), 'Аня Петрова')
  assert.equal(sanitizeName('x'.repeat(40)).length, 24)
  assert.equal(sanitizeName(42), '')
  assert.equal(sanitizeName(null), '')
})

test('makePresence: работающий таймер виден, пауза и простой — нет; статистика за сегодня', () => {
  const dateKey = '2026-12-31'
  const stats = { '2026-12-31': { sessions: 2, minutes: 50 }, '2026-12-30': { sessions: 1, minutes: 25 } }
  const running = makePresence({ name: 'Аня', timer: { mode: 'focus', endsAt: 1_000_000 }, stats, dateKey })
  assert.deepEqual(running, {
    name: 'Аня',
    mode: 'focus',
    endsAt: 1_000_000,
    sessions: 2,
    minutes: 50,
    streak: 2,
    updatedAt: running.updatedAt,
  })

  const paused = makePresence({ name: 'Аня', timer: { mode: 'focus', endsAt: null }, stats, dateKey })
  assert.equal(paused.mode, null)
  assert.equal(paused.endsAt, null, 'Number(null) — это 0, поэтому null проверяем отдельно')
  assert.equal(makePresence({ name: 'Аня', timer: null, stats, dateKey }).mode, null)
  assert.equal(makePresence({ name: 'Аня', timer: { mode: 'focus', endsAt: 'скоро' }, stats, dateKey }).mode, null)
})

test('sanitizePresence: мусор отбрасываем, числа приводим', () => {
  assert.equal(sanitizePresence(null), null)
  assert.equal(sanitizePresence({ name: '   ' }), null)
  assert.deepEqual(
    sanitizePresence({ name: ' Бо ', mode: 'break', endsAt: '500', sessions: '3', minutes: -5, streak: null }),
    {
      name: 'Бо',
      mode: 'break',
      endsAt: 500,
      sessions: 3,
      minutes: 0,
      streak: 0,
      updatedAt: 0,
    },
  )
  assert.equal(sanitizePresence({ name: 'Бо', mode: 'sleep', endsAt: 500 }).mode, null)
})

test('presenceStatus: сколько осталось; законченный интервал — уже не статус', () => {
  const now = 1_000_000
  assert.deepEqual(presenceStatus({ mode: 'focus', endsAt: now + 30_000 }, now), { mode: 'focus', secondsLeft: 30 })
  assert.equal(presenceStatus({ mode: 'focus', endsAt: now - 5_000 }, now), null)
  assert.equal(presenceStatus({ mode: null, endsAt: null }, now), null)
  assert.equal(presenceStatus(null, now), null)
})

test('rankFriends: больше минут сегодня — выше, при равенстве смотрим сессии и имя', () => {
  const ranked = rankFriends([
    { id: 'c', name: 'Виктор', minutes: 30, sessions: 1 },
    { id: 'a', name: 'Яна', minutes: 30, sessions: 2 },
    { id: 'b', name: 'Аня', minutes: 60, sessions: 2 },
    { id: 'd', name: 'Борис', minutes: 0, sessions: 0 },
  ])
  assert.deepEqual(
    ranked.map((friend) => friend.id),
    ['b', 'a', 'c', 'd'],
  )
})

test('надгробия: копим уникальные id, чистим мусор, режем хвост', () => {
  const tombstones = addTombstones(createTombstones(), { members: ['m1'], expenses: ['e1', 'e1', 42, null] })
  assert.deepEqual(tombstones, { members: ['m1'], expenses: ['e1'] })
  const more = addTombstones(tombstones, { members: ['m1', 'm2'] })
  assert.deepEqual(more.members, ['m1', 'm2'])
  assert.deepEqual(sanitizeTombstones({ members: 'm1', expenses: ['e1', 'e2', 'e2'] }), {
    members: [],
    expenses: ['e1', 'e2'],
  })
  assert.deepEqual(sanitizeTombstones(undefined), { members: [], expenses: [] })
})

test('mergeSplits: новичок получает всё, что есть в комнате, и отдаёт своё', () => {
  const mine = splitOf([member('a', 'Анна')], [expense('e1', 'a', ['a'])])
  const theirs = splitOf(
    [member('a', 'Анна'), member('b', 'Борис')],
    [expense('e1', 'a', ['a']), expense('e2', 'b', ['a', 'b'], { createdAt: 2 })],
  )

  const merged = mergeSplits(mine, theirs)
  assert.equal(merged.changed, true)
  assert.deepEqual(
    merged.members.map((m) => m.id),
    ['a', 'b'],
  )
  assert.deepEqual(
    merged.expenses.map((e) => e.id),
    ['e1', 'e2'],
  )
  assert.equal(mergeSplits(merged, theirs).changed, false, 'повторное слияние ничего не меняет')
})

test('mergeSplits: удалённое не возвращается, даже если у друга оно ещё есть', () => {
  const removed = splitOf([], [], { members: ['a'], expenses: ['e1'] })
  const stale = splitOf([member('a', 'Анна')], [expense('e1', 'a', ['a'])])
  const merged = mergeSplits(removed, stale)
  assert.equal(merged.changed, false)
  assert.deepEqual(merged.members, [])
  assert.deepEqual(merged.expenses, [])
})

test('mergeSplits: удаление уходит в другую сторону — друг тоже вычёркивает', () => {
  const mine = splitOf([], [], { members: ['a'], expenses: ['e1'] })
  const stale = splitOf(
    [member('a', 'Анна'), member('b', 'Борис')],
    [expense('e1', 'a', ['a', 'b']), expense('e2', 'b', ['b'])],
  )
  const merged = mergeSplits(stale, mine)
  assert.equal(merged.changed, true)
  assert.deepEqual(
    merged.members.map((m) => m.id),
    ['b'],
  )
  assert.deepEqual(
    merged.expenses.map((e) => e.id),
    ['e2'],
  )
})

test('mergeSplits: одного человека, добавленного с разными id, склеиваем по имени', () => {
  const mine = splitOf([member('a1', 'Анна')], [expense('x1', 'a1', ['a1'], { createdAt: 1 })])
  const theirs = splitOf([member('b1', ' анна ')], [expense('y1', 'b1', ['b1'], { createdAt: 2 })])
  const merged = mergeSplits(mine, theirs)
  assert.deepEqual(
    merged.members.map((m) => [m.id, m.name]),
    [['a1', 'Анна']],
  )
  assert.deepEqual(
    merged.expenses.map((e) => [e.id, e.payerId, e.participantIds]),
    [
      ['x1', 'a1', ['a1']],
      ['y1', 'a1', ['a1']],
    ],
    'чужой чек перепривязан к нашему id',
  )
})

test('mergeSplits: чек удалённого плательщика не выживает, порядок — по дате', () => {
  // У нас «Злой» уже удалён, друг ещё не в курсе и держит его чек
  const mine = splitOf([member('a', 'Анна')], [expense('late', 'a', ['a'], { createdAt: 20 })], {
    members: ['z'],
    expenses: [],
  })
  const theirs = splitOf(
    [member('a', 'Анна'), member('z', 'Злой')],
    [expense('early', 'a', ['a'], { createdAt: 10 }), expense('gone', 'z', ['a'], { createdAt: 5 })],
  )
  const merged = mergeSplits(mine, theirs)
  assert.deepEqual(
    merged.members.map((m) => m.id),
    ['a'],
  )
  assert.deepEqual(
    merged.expenses.map((e) => e.id),
    ['early', 'late'],
  )
})

test('sanitizeSplit: проверяет форму и лимиты, иначе null', () => {
  assert.equal(sanitizeSplit(null), null)
  assert.equal(sanitizeSplit('nope'), null)
  assert.deepEqual(sanitizeSplit({ members: [], expenses: 'мусор' }), {
    members: [],
    expenses: [],
    tombstones: { members: [], expenses: [] },
  })
  const crowd = Array.from({ length: 51 }, (_, index) => member(`m${index}`, `№${index}`))
  assert.equal(sanitizeSplit({ members: crowd, expenses: [] }), null)
})

test('describeRoomError: понятные тексты для кодов Trystero, остальное — как есть', () => {
  assert.match(describeRoomError({ code: 'decrypt-failed' }), /код/)
  assert.match(describeRoomError(new Error('странная ошибка')), /странная/)
  assert.equal(describeRoomError(null), 'Не удалось подключиться к комнате')
  assert.equal(describeRoomError({}), 'Не удалось подключиться к комнате')
})
