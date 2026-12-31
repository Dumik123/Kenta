import { useMemo, useState } from 'react'
import { Receipt, Sparkles, UserPlus, Users } from 'lucide-react'
import { usePersistentState } from '../hooks/usePersistentState'
import { formatMoney, uid } from '../utils/helpers'
import { computeSplit } from '../utils/splitMath'
import { STORAGE_KEYS } from '../utils/storage'
import ExpenseForm from './ExpenseForm'
import SplitResults from './SplitResults'
import { inputClass } from './styles'
import { Avatar, Button, Card, CardHeader, ConfirmButton, EmptyState } from './ui'

const sanitizeMembers = (list) =>
  Array.isArray(list)
    ? list
        .filter((m) => m && typeof m.id === 'string' && typeof m.name === 'string')
        .map((m) => ({ id: m.id, name: m.name }))
    : []

const sanitizeExpenses = (list) =>
  Array.isArray(list)
    ? list
        .filter(
          (e) => e && typeof e.id === 'string' && typeof e.payerId === 'string' && Array.isArray(e.participantIds),
        )
        .map((e) => ({
          id: e.id,
          createdAt: Number(e.createdAt) || 0,
          payerId: e.payerId,
          amount: Number(e.amount) || 0,
          description: typeof e.description === 'string' ? e.description : '',
          participantIds: e.participantIds.filter((id) => typeof id === 'string'),
        }))
    : []

const SAMPLE = {
  members: ['Анна', 'Борис', 'Виктор'],
  expenses: [
    { payer: 'Анна', amount: 3000, description: 'Ужин в ресторане', for: 'all' },
    { payer: 'Борис', amount: 600, description: 'Такси до дома', for: ['Борис', 'Виктор'] },
    { payer: 'Виктор', amount: 1500, description: 'Продукты на завтрак', for: 'all' },
  ],
}

export default function BillSplitter() {
  const [members, setMembers] = usePersistentState(STORAGE_KEYS.members, [], sanitizeMembers)
  const [expenses, setExpenses] = usePersistentState(STORAGE_KEYS.expenses, [], sanitizeExpenses)
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState('')

  const result = useMemo(() => computeSplit(members, expenses), [members, expenses])
  const isEmpty = members.length === 0 && expenses.length === 0

  const addMember = (event) => {
    event.preventDefault()
    const value = name.trim().replace(/\s+/g, ' ')
    if (!value) return
    if (members.some((m) => m.name.toLowerCase() === value.toLowerCase())) {
      setNameError('Участник с таким именем уже есть')
      return
    }
    setMembers((list) => [...list, { id: uid(), name: value }])
    setName('')
    setNameError('')
  }

  const removeMember = (id) => {
    setMembers((list) => list.filter((m) => m.id !== id))
    // Удаляем чеки, где он платил, и убираем его из долей остальных чеков
    setExpenses((list) =>
      list
        .filter((expense) => expense.payerId !== id)
        .map((expense) =>
          expense.participantIds.includes(id)
            ? { ...expense, participantIds: expense.participantIds.filter((p) => p !== id) }
            : expense,
        ),
    )
  }

  const addExpense = (data) => setExpenses((list) => [...list, { id: uid(), createdAt: Date.now(), ...data }])

  const removeExpense = (id) => setExpenses((list) => list.filter((expense) => expense.id !== id))

  const loadSample = () => {
    const sampleMembers = SAMPLE.members.map((memberName) => ({ id: uid(), name: memberName }))
    const idOf = (memberName) => sampleMembers.find((m) => m.name === memberName).id
    setMembers(sampleMembers)
    setExpenses(
      SAMPLE.expenses.map((e) => ({
        id: uid(),
        createdAt: Date.now(),
        payerId: idOf(e.payer),
        amount: e.amount,
        description: e.description,
        participantIds: e.for === 'all' ? sampleMembers.map((m) => m.id) : e.for.map(idOf),
      })),
    )
  }

  const expenseList = [...expenses].reverse()

  return (
    <div className="split-layout">
      {/* Участники */}
      <Card className="area-parts">
        <CardHeader
          icon={Users}
          title="Участники"
          subtitle={members.length ? `${members.length} чел. — делите расходы вместе` : 'Кто делит чеки?'}
        />
        <form onSubmit={addMember} className="flex gap-2">
          <input
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              if (nameError) setNameError('')
            }}
            placeholder="Имя участника"
            aria-label="Имя нового участника"
            maxLength={24}
            className={inputClass}
          />
          <Button type="submit" className="w-12 shrink-0 px-0 sm:w-auto sm:px-5" aria-label="Добавить участника">
            <UserPlus className="h-5 w-5" />
            <span className="hidden sm:inline">Добавить</span>
          </Button>
        </form>
        {nameError && (
          <p role="alert" className="mt-2 text-xs font-medium text-danger animate-fade-up">
            {nameError}
          </p>
        )}
        {members.length === 0 ? (
          <p className="mt-4 text-sm text-muted">
            Добавьте хотя бы двух участников — например, себя и друзей из вашей компании.
          </p>
        ) : (
          <ul className="mt-4 flex animate-fade-up flex-wrap gap-2">
            {members.map((m, index) => (
              <li
                key={m.id}
                className="flex animate-pop items-center gap-2 rounded-full border border-line bg-surface-2 py-1 pl-1.5 pr-1.5 text-sm font-semibold"
              >
                <Avatar name={m.name} seed={index} size="sm" />
                {m.name}
                <ConfirmButton onConfirm={() => removeMember(m.id)} title={`Удалить ${m.name}`} confirmText="Точно?" />
              </li>
            ))}
          </ul>
        )}
        {members.length > 0 && (
          <p className="mt-3 text-xs text-muted">При удалении участника пропадают и чеки, где он платил.</p>
        )}
      </Card>

      {/* Форма траты */}
      <div className="area-form">
        <ExpenseForm members={members} onAdd={addExpense} />
      </div>

      {/* Итоги */}
      <div className="area-results lg:self-start">
        <SplitResults result={result} />
      </div>

      {/* Список чеков */}
      <Card className="area-expenses">
        <CardHeader
          icon={Receipt}
          title="Чеки"
          subtitle={expenses.length ? `${expenses.length} шт. · ${formatMoney(result.total)}` : 'История трат'}
        />
        {expenses.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="Чеков пока нет"
            hint={
              isEmpty
                ? 'Или посмотрите, как работает расчёт, на готовом примере'
                : 'Добавьте трату выше — она появится здесь'
            }
            action={
              isEmpty ? (
                <Button variant="ghost" onClick={loadSample}>
                  <Sparkles className="h-4 w-4" /> Заполнить примером
                </Button>
              ) : null
            }
          />
        ) : (
          <ul className="space-y-2">
            {expenseList.map((expense) => {
              const payerIndex = members.findIndex((m) => m.id === expense.payerId)
              const payer = members[payerIndex]
              const participantNames = expense.participantIds
                .map((id) => members.find((m) => m.id === id)?.name)
                .filter(Boolean)
              return (
                <li
                  key={expense.id}
                  className="animate-fade-up rounded-2xl border border-line bg-surface-2/60 p-3 transition-colors hover:border-muted sm:p-4"
                >
                  <div className="flex items-start gap-3">
                    <Avatar name={payer?.name ?? '?'} seed={payerIndex} className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-semibold sm:truncate">{expense.description || 'Без описания'}</p>
                      <p className="mt-0.5 break-words text-sm text-muted">
                        Оплата: {payer?.name ?? 'участник удалён'} · За: {participantNames.join(', ') || '—'}
                      </p>
                    </div>
                    <span className="shrink-0 text-base font-bold tabular-nums sm:text-lg">
                      {formatMoney(expense.amount)}
                    </span>
                    <ConfirmButton
                      onConfirm={() => removeExpense(expense.id)}
                      title="Удалить чек"
                      className="mt-1 self-start"
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
