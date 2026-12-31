import { useCallback } from 'react'
import { uid } from '../utils/helpers'
import { addTombstones, createTombstones, sanitizeTombstones } from '../utils/friends'
import { sanitizeExpenses, sanitizeMembers } from '../utils/splitData'
import { STORAGE_KEYS } from '../utils/storage'
import { usePersistentState } from './usePersistentState'
import { useSharedSplit, withSharedSplit } from './useSharedSplit'

const SAMPLE = {
  members: ['Анна', 'Борис', 'Виктор'],
  expenses: [
    { payer: 'Анна', amount: 3000, description: 'Ужин в ресторане', for: 'all' },
    { payer: 'Борис', amount: 600, description: 'Такси до дома', for: ['Борис', 'Виктор'] },
    { payer: 'Виктор', amount: 1500, description: 'Продукты на завтрак', for: 'all' },
  ],
}

/**
 * Расчёт чеков: участники, чеки и память об удалённом.
 * Живёт в App, а не в сплиттере, потому что нужен ещё и комнате друзей — там расчёт общий.
 */
export function useSplitState() {
  const share = useSharedSplit()
  // Свои данные — или, если своих нет вообще, расчёт из ссылки, по которой открыли приложение
  const [members, setMembers] = usePersistentState(STORAGE_KEYS.members, withSharedSplit([], 'members'), (saved) =>
    withSharedSplit(sanitizeMembers(saved), 'members'),
  )
  const [expenses, setExpenses] = usePersistentState(STORAGE_KEYS.expenses, withSharedSplit([], 'expenses'), (saved) =>
    withSharedSplit(sanitizeExpenses(saved), 'expenses'),
  )
  const [tombstones, setTombstones] = usePersistentState(
    STORAGE_KEYS.splitTombstones,
    createTombstones(),
    sanitizeTombstones,
  )

  /** Добавляет участника. Возвращает текст ошибки или null, если получилось */
  const addMember = useCallback(
    (rawName) => {
      const name = rawName.trim().replace(/\s+/g, ' ')
      if (!name) return 'Введите имя'
      if (members.some((m) => m.name.toLowerCase() === name.toLowerCase())) return 'Участник с таким именем уже есть'
      setMembers((list) => [...list, { id: uid(), name }])
      return null
    },
    [members, setMembers],
  )

  // Удаляем чеки, где человек платил, и убираем его из долей остальных. Память об этом нужна,
  // чтобы друг из комнаты, у которого участник ещё остался, не вернул всё обратно
  const removeMember = useCallback(
    (id) => {
      setMembers((list) => list.filter((member) => member.id !== id))
      setExpenses((list) =>
        list
          .filter((expense) => expense.payerId !== id)
          .map((expense) =>
            expense.participantIds.includes(id)
              ? { ...expense, participantIds: expense.participantIds.filter((participant) => participant !== id) }
              : expense,
          ),
      )
      const paid = expenses.filter((expense) => expense.payerId === id).map((expense) => expense.id)
      setTombstones((current) => addTombstones(current, { members: [id], expenses: paid }))
    },
    [expenses, setExpenses, setMembers, setTombstones],
  )

  const addExpense = useCallback(
    (data) => setExpenses((list) => [...list, { id: uid(), createdAt: Date.now(), ...data }]),
    [setExpenses],
  )

  const removeExpense = useCallback(
    (id) => {
      setExpenses((list) => list.filter((expense) => expense.id !== id))
      setTombstones((current) => addTombstones(current, { expenses: [id] }))
    },
    [setExpenses, setTombstones],
  )

  /** Полностью заменить расчёт другим — например, присланным по ссылке. Прежнее считаем удалённым */
  const replaceSplit = useCallback(
    (nextMembers, nextExpenses) => {
      setTombstones((current) =>
        addTombstones(current, {
          members: members.map((member) => member.id),
          expenses: expenses.map((expense) => expense.id),
        }),
      )
      setMembers(nextMembers)
      setExpenses(nextExpenses)
    },
    [expenses, members, setExpenses, setMembers, setTombstones],
  )

  /** Применить расчёт, слитый с комнатой: в нём удалённое уже учтено, ничего дописывать не надо */
  const applyMerged = useCallback(
    (merged) => {
      setMembers(merged.members)
      setExpenses(merged.expenses)
      setTombstones(merged.tombstones)
    },
    [setExpenses, setMembers, setTombstones],
  )

  const loadSample = () => {
    const sampleMembers = SAMPLE.members.map((name) => ({ id: uid(), name }))
    const idOf = (name) => sampleMembers.find((member) => member.name === name).id
    replaceSplit(
      sampleMembers,
      SAMPLE.expenses.map((sample, index) => ({
        id: uid(),
        createdAt: Date.now() + index, // чеки в примере идут по порядку
        payerId: idOf(sample.payer),
        amount: sample.amount,
        description: sample.description,
        participantIds: sample.for === 'all' ? sampleMembers.map((member) => member.id) : sample.for.map(idOf),
      })),
    )
  }

  return {
    members,
    expenses,
    tombstones,
    addMember,
    removeMember,
    addExpense,
    removeExpense,
    replaceSplit,
    applyMerged,
    loadSample,
    share,
  }
}
