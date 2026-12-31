import assert from 'node:assert/strict'
import test from 'node:test'
import { LIMITS, decodeSplit, encodeSplit } from './splitShare.js'

const m = (...names) => names.map((name, index) => ({ id: `member-${index}`, name }))
const e = (payerId, amount, participantIds, description = 'Ужин', createdAt = 1_700_000_000_000) => ({
  id: `expense-${payerId}-${amount}`,
  payerId,
  amount,
  description,
  participantIds,
  createdAt,
})

const summary = (split) => ({
  members: split.members.map((member) => member.name),
  expenses: split.expenses.map((expense) => [expense.description, expense.amount, expense.createdAt]),
})

/** Кодирует текст в base64url так же, как это сделал бы отправитель ссылки */
const link = (text) => {
  const bytes = new TextEncoder().encode(text)
  return `#split=${btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')}`
}
const pack = (payload) => link(JSON.stringify(payload))

test('encodeSplit → decodeSplit: круговой проход с кириллицей, эмодзи и дробными суммами', () => {
  const members = m('Анна', 'Борис', 'Виктор 🎉')
  const expenses = [
    e('member-0', 3000, ['member-0', 'member-1', 'member-2'], 'Ужин в ресторане'),
    e('member-1', 600.5, ['member-1', 'member-2'], 'Такси 🚕'),
  ]
  const hash = encodeSplit(members, expenses)
  assert.ok(hash.startsWith('#split='))
  assert.ok(/^#split=[A-Za-z0-9_-]+$/.test(hash), 'в ссылке не должно быть символов, ломающих URL')

  const decoded = decodeSplit(hash)
  assert.deepEqual(summary(decoded), {
    members: ['Анна', 'Борис', 'Виктор 🎉'],
    expenses: [
      ['Ужин в ресторане', 3000, 1_700_000_000_000],
      ['Такси 🚕', 600.5, 1_700_000_000_000],
    ],
  })
})

test('decodeSplit: id свежие, но связи плательщик → участник сохраняются', () => {
  const members = m('Анна', 'Борис', 'Виктор')
  const decoded = decodeSplit(encodeSplit(members, [e('member-1', 600, ['member-1', 'member-2'], 'Такси')]))
  const ids = new Set(decoded.members.map((member) => member.id))
  assert.equal(ids.size, 3, 'id участников не повторяются')
  assert.ok(
    !decoded.members.some((member) => member.id.startsWith('member-')),
    'старые id не должны переходить в ссылку',
  )
  const payer = decoded.members.find((member) => member.name === 'Борис')
  assert.equal(decoded.expenses[0].payerId, payer.id)
  assert.deepEqual(
    decoded.expenses[0].participantIds.map((id) => decoded.members.find((member) => member.id === id).name),
    ['Борис', 'Виктор'],
  )
  assert.equal(decoded.expenses[0].id.length > 0, true)
})

test('encodeSplit: чеки удалённого участника и лишние id в долях отбрасываются', () => {
  const members = m('Анна', 'Борис')
  const expenses = [
    e('ghost', 100, ['member-0'], 'Чужой чек'),
    e('member-0', 500, ['member-0', 'member-1', 'ghost'], 'Продукты'),
  ]
  const decoded = decodeSplit(encodeSplit(members, expenses))
  assert.deepEqual(
    decoded.members.map((member) => member.name),
    ['Анна', 'Борис'],
  )
  assert.equal(decoded.expenses.length, 1)
  assert.equal(
    decoded.expenses[0].participantIds.every((id) => decoded.members.some((member) => member.id === id)),
    true,
  )
})

test('ссылка остаётся короткой: 5 участников и 20 чеков — меньше 4000 символов', () => {
  const members = m('Анна', 'Борис', 'Виктор', 'Галина', 'Дмитрий')
  const everyone = members.map((member) => member.id)
  const expenses = Array.from({ length: 20 }, (_, index) =>
    e(members[index % 5].id, 1234.56, everyone, index === 0 ? 'Ужин в ресторане на всех' : 'Продукты'),
  )
  const hash = encodeSplit(members, expenses)
  assert.ok(hash.length < 4000, `получилось ${hash.length} символов`)
})

test('decodeSplit: мусор, чужой формат и превышение лимитов дают null', () => {
  assert.equal(decodeSplit(''), null)
  assert.equal(decodeSplit(null), null)
  assert.equal(decodeSplit(undefined), null)
  assert.equal(decodeSplit('#focus'), null)
  assert.equal(decodeSplit('#split=not-base64!!'), null)
  assert.equal(decodeSplit(link('hello')), null) // не JSON-структура
  assert.equal(decodeSplit(link('[1,["Анна"],[]]')), null) // чужая версия
  assert.equal(decodeSplit(link('["v1",[],[]]')), null) // нет участников
  assert.equal(decodeSplit(pack(['v1', Array(LIMITS.members + 1).fill('А'), []])), null, 'слишком много участников')
  assert.equal(
    decodeSplit(pack(['v1', ['А'], Array(LIMITS.expenses + 1).fill([0, 10, '', [0], 0])])),
    null,
    'слишком много чеков',
  )
  assert.equal(decodeSplit(`#split=${'A'.repeat(LIMITS.payloadLength + 1)}`), null, 'ссылка длиннее лимита')
})

test('decodeSplit: битые записи внутри ссылки дают null целиком', () => {
  assert.equal(decodeSplit(pack(['v1', ['Анна'], [[5, 100, '', [0], 0]]])), null, 'плательщик вне списка')
  assert.equal(decodeSplit(pack(['v1', ['Анна'], [[0, -5, '', [0], 0]]])), null, 'отрицательная сумма')
  assert.equal(decodeSplit(pack(['v1', ['Анна'], [[0, 100, '', [], 0]]])), null, 'никто не участвовал')
  assert.equal(decodeSplit(pack(['v1', ['Анна'], [[0, 100, '', [7], 0]]])), null, 'участник вне списка')
  assert.equal(decodeSplit(pack(['v1', ['', 'Анна'], []])), null, 'пустое имя')
  assert.equal(decodeSplit(pack(['v1', ['Анна'], 'не массив'])), null)
  assert.equal(decodeSplit(pack(['v1', ['Анна'], [null]])), null)
})

test('decodeSplit: дубли участников в доле схлопываются, сумма округляется до копеек', () => {
  const decoded = decodeSplit(
    encodeSplit(m('Анна', 'Борис'), [e('member-0', 100.005, ['member-0', 'member-1', 'member-1'])]),
  )
  assert.equal(decoded.expenses[0].participantIds.length, 2)
  assert.equal(decoded.expenses[0].amount, 100.01)
})
