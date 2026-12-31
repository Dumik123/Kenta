import assert from 'node:assert/strict'
import test from 'node:test'
import { sanitizeExpenses, sanitizeMembers } from './splitData.js'

test('sanitizeMembers: лишние поля отбрасываются, мусор — тоже', () => {
  const members = sanitizeMembers([
    { id: 'a', name: 'Анна', extra: 'x' },
    { id: 'b', name: 'Борис', extra: 'y' },
    null,
    { id: 1, name: 'Виктор' },
    { id: 'c' },
    'строка',
  ])
  assert.deepEqual(members, [
    { id: 'a', name: 'Анна' },
    { id: 'b', name: 'Борис' },
  ])
  assert.deepEqual(sanitizeMembers(null), [])
  assert.deepEqual(sanitizeMembers('не массив'), [])
})

test('sanitizeExpenses: числа приводятся, пустое описание — строка, битые доли вычищаются', () => {
  const expenses = sanitizeExpenses([
    {
      id: 'e1',
      createdAt: '1700000000000',
      payerId: 'a',
      amount: '1500.5',
      description: undefined,
      participantIds: ['a', 'b', 42, null, 'a'],
      extra: true,
    },
    { id: 'e2', payerId: 'a' }, // нет participantIds
    { id: 'e3', payerId: 'a', amount: 'abc', participantIds: [], description: 'Такси' },
  ])
  assert.deepEqual(expenses, [
    {
      id: 'e1',
      createdAt: 1700000000000,
      payerId: 'a',
      amount: 1500.5,
      description: '',
      participantIds: ['a', 'b', 'a'],
    },
    { id: 'e3', createdAt: 0, payerId: 'a', amount: 0, description: 'Такси', participantIds: [] },
  ])
  assert.deepEqual(sanitizeExpenses(undefined), [])
})
