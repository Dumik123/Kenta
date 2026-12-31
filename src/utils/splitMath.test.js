import assert from 'node:assert/strict'
import test from 'node:test'
import { computeSplit, settleDebts, splitEvenly } from './splitMath.js'

const m = (...names) => names.map((name, i) => ({ id: `m${i}`, name }))
const e = (payerId, amount, participantIds, description = '') => ({
  payerId,
  amount,
  participantIds,
  description,
})
const byName = (result, name) => result.perMember.find((p) => p.name === name)

test('splitEvenly: части в сумме дают ровно исходную сумму', () => {
  assert.deepEqual(splitEvenly(10000, 3), [3334, 3333, 3333])
  assert.deepEqual(splitEvenly(10000, 4), [2500, 2500, 2500, 2500])
  assert.deepEqual(splitEvenly(0, 3), [0, 0, 0])
  assert.deepEqual(splitEvenly(10, 0), [])
  assert.deepEqual(splitEvenly(7, 5), [2, 2, 1, 1, 1])
})

test('классический пример: трое, три чека', () => {
  const members = m('Анна', 'Борис', 'Виктор')
  const expenses = [
    e('m0', 3000, ['m0', 'm1', 'm2'], 'Ужин'),
    e('m1', 600, ['m1', 'm2'], 'Такси'),
    e('m2', 1500, ['m0', 'm1', 'm2'], 'Продукты'),
  ]
  const r = computeSplit(members, expenses)

  assert.equal(r.total, 5100)
  assert.equal(r.expenseCount, 3)
  // Ужин: по 1000 каждому, такси: по 300 Борису и Виктору, продукты: по 500 каждому
  // Анна: 3000 − 1500, Борис: 600 − 1800, Виктор: 1500 − 1800
  assert.equal(byName(r, 'Анна').balance, 1500)
  assert.equal(byName(r, 'Борис').balance, -1200)
  assert.equal(byName(r, 'Виктор').balance, -300)

  assert.deepEqual(
    r.settlements.map((t) => [t.fromName, t.toName, t.amount]),
    [
      ['Борис', 'Анна', 1200],
      ['Виктор', 'Анна', 300],
    ],
  )
  assert.equal(r.isSettled, false)
})

test('деление на троих без потери копеек', () => {
  const members = m('A', 'B', 'C')
  const r = computeSplit(members, [e('m0', 1000, ['m0', 'm1', 'm2'])])

  assert.equal(byName(r, 'A').share, 333.34)
  assert.equal(byName(r, 'B').share, 333.33)
  assert.equal(byName(r, 'C').share, 333.33)
  const sum = r.perMember.reduce((acc, p) => acc + p.balance, 0)
  assert.ok(Math.abs(sum) < 1e-9, `балансы должны сходиться в ноль, получили ${sum}`)
  assert.equal(r.settlements.length, 2)
  assert.equal(
    r.settlements.reduce((acc, t) => acc + t.amount, 0),
    byName(r, 'A').balance,
  )
})

test('чек только на себя — никому ничего не должен', () => {
  const members = m('A', 'B')
  const r = computeSplit(members, [e('m0', 500, ['m0'])])
  assert.equal(r.total, 500)
  assert.equal(r.isSettled, true)
  assert.deepEqual(r.settlements, [])
})

test('круговой долг взаимно гасится', () => {
  const members = m('A', 'B', 'C')
  const expenses = [e('m0', 100, ['m1']), e('m1', 100, ['m2']), e('m2', 100, ['m0'])]
  const r = computeSplit(members, expenses)
  assert.equal(r.total, 300)
  assert.equal(r.isSettled, true)
})

test('несколько должников гасятся одним кредитором', () => {
  const balances = new Map([
    ['a', 300],
    ['b', -100],
    ['c', -200],
  ])
  assert.deepEqual(settleDebts(balances), [
    { from: 'c', to: 'a', amount: 200 },
    { from: 'b', to: 'a', amount: 100 },
  ])
})

test('невалидные чеки игнорируются', () => {
  const members = m('A', 'B')
  const r = computeSplit(members, [
    e('unknown', 100, ['m0', 'm1']), // чужой плательщик
    e('m0', 0, ['m0', 'm1']), // нулевая сумма
    e('m0', -50, ['m0']), // отрицательная сумма
    e('m0', 200, ['ghost']), // нет валидных участников
    e('m0', 400, ['m0', 'm1', 'm0', 'ghost']), // дубликаты и лишние id
  ])
  assert.equal(r.total, 400)
  assert.equal(r.expenseCount, 1)
  assert.equal(byName(r, 'A').share, 200)
  assert.equal(byName(r, 'B').share, 200)
})

test('пустые данные', () => {
  const r = computeSplit([], [])
  assert.equal(r.total, 0)
  assert.deepEqual(r.perMember, [])
  assert.deepEqual(r.settlements, [])
  assert.equal(r.isSettled, false)
})

test('стресс: 500 случайных наборов — переводы всегда гасят все долги', () => {
  let seed = 42
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  for (let iteration = 0; iteration < 500; iteration++) {
    const members = m(...Array.from({ length: 2 + Math.floor(random() * 5) }, (_, i) => `P${i}`))
    const expenses = Array.from({ length: Math.floor(random() * 12) }, () => {
      const participants = members.filter(() => random() < 0.6).map((x) => x.id)
      return e(members[Math.floor(random() * members.length)].id, Math.round(random() * 100000) / 100, participants)
    })

    const r = computeSplit(members, expenses)
    const after = new Map(r.perMember.map((p) => [p.id, Math.round(p.balance * 100)]))
    for (const t of r.settlements) {
      assert.ok(t.amount > 0, 'сумма перевода должна быть положительной')
      after.set(t.from, after.get(t.from) + Math.round(t.amount * 100))
      after.set(t.to, after.get(t.to) - Math.round(t.amount * 100))
    }
    for (const [id, balance] of after) {
      assert.equal(balance, 0, `после переводов баланс ${id} должен быть нулевым`)
    }
    assert.ok(r.settlements.length <= members.length - 1, 'переводов не больше, чем участников − 1')
  }
})
