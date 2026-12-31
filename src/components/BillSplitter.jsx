import { useMemo, useState } from 'react'
import { HeartHandshake, Link2, Receipt, Sparkles, UserPlus, Users } from 'lucide-react'
import { formatMoney, pluralRu } from '../utils/helpers'
import { computeSplit } from '../utils/splitMath'
import { encodeSplit } from '../utils/splitShare'
import ExpenseForm from './ExpenseForm'
import SplitResults from './SplitResults'
import { inputClass } from './styles'
import { Avatar, Button, Card, CardHeader, ConfirmButton, EmptyState } from './ui'

const MEMBER = ['участник', 'участника', 'участников']
const RECEIPT = ['чек', 'чека', 'чеков']

/** Вопрос: открыть присланный по ссылке расчёт вместо своего */
function SharedSplitNotice({ shared, onAccept, onDecline }) {
  return (
    <div
      role="alertdialog"
      aria-labelledby="shared-split-title"
      className="mb-6 flex animate-fade-up flex-col gap-4 rounded-2xl border border-accent/30 bg-accent-soft/60 p-4 sm:flex-row sm:items-center"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-fg">
        <Link2 className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <div className="min-w-0 flex-1">
        <p id="shared-split-title" className="font-semibold">
          Вам прислали расчёт: {shared.members.length} {pluralRu(shared.members.length, MEMBER)} и{' '}
          {shared.expenses.length} {pluralRu(shared.expenses.length, RECEIPT)}
        </p>
        <p className="text-sm text-muted">Открыть его вместо вашего? Текущие участники и чеки заменятся</p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button size="sm" onClick={onAccept}>
          Открыть
        </Button>
        <Button size="sm" variant="ghost" onClick={onDecline}>
          Отмена
        </Button>
      </div>
    </div>
  )
}

/**
 * Сплиттер чеков. Сам ничего не хранит: участники, чеки и действия с ними приходят из App
 * (useSplitState) — они же нужны комнате друзей, где расчёт общий.
 *
 * @param {object} props
 * @param {array} props.members
 * @param {array} props.expenses
 * @param {object} props.actions — addMember, removeMember, addExpense, removeExpense, replaceSplit, loadSample
 * @param {object} props.share — расчёт из ссылки и вопрос о замене (useSplitState → share)
 * @param {number} props.friendsOnline — сколько друзей сейчас в комнате
 */
export default function BillSplitter({ members, expenses, actions, share, friendsOnline = 0 }) {
  const { addMember, removeMember, addExpense, removeExpense, replaceSplit, loadSample } = actions
  const { shared, prompted, close } = share
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState('')

  const result = useMemo(() => computeSplit(members, expenses), [members, expenses])
  const isEmpty = members.length === 0 && expenses.length === 0

  // Ссылка на расчёт: участники и чеки закодированы в ней самой — сервер не нужен
  const getShareLink = () => `${window.location.origin}${window.location.pathname}${encodeSplit(members, expenses)}`

  const openShared = () => {
    replaceSplit(shared.members, shared.expenses)
    close()
  }

  const submitMember = (event) => {
    event.preventDefault()
    const error = addMember(name)
    if (error) {
      setNameError(error)
      return
    }
    setName('')
    setNameError('')
  }

  const expenseList = [...expenses].reverse()

  return (
    <>
      {prompted && <SharedSplitNotice shared={shared} onAccept={openShared} onDecline={close} />}
      {friendsOnline > 0 && (
        <p className="mb-6 flex items-center gap-2 rounded-2xl border border-accent/30 bg-accent-soft/60 px-4 py-3 text-sm">
          <HeartHandshake className="h-4 w-4 shrink-0 text-accent-text" />
          Расчёт общий с друзьями ({friendsOnline} онлайн): изменения синхронизируются сами
        </p>
      )}
      <div className="split-layout">
        {/* Участники */}
        <Card className="area-parts">
          <CardHeader
            icon={Users}
            title="Участники"
            subtitle={members.length ? `${members.length} чел. — делите расходы вместе` : 'Кто делит чеки?'}
          />
          <form onSubmit={submitMember} className="flex gap-2">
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
                  <ConfirmButton
                    onConfirm={() => removeMember(m.id)}
                    title={`Удалить ${m.name}`}
                    confirmText="Точно?"
                  />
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
          <SplitResults result={result} getShareLink={getShareLink} />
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
    </>
  )
}
