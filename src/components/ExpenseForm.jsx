import { useState } from 'react'
import { Check, Plus, Receipt } from 'lucide-react'
import { parseAmount } from '../utils/helpers'
import { focusRing, inputClass } from './styles'
import { Avatar, Button, Card, CardHeader, Field, Select } from './ui'

export default function ExpenseForm({ members, onAdd }) {
  // Запоминаем только выбор пользователя, остальное выводим из members прямо при рендере:
  // тогда удалённый участник исчезает сам, а новый автоматически попадает в долю
  const [chosenPayerId, setPayerId] = useState('')
  const [excludedIds, setExcludedIds] = useState([])
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [touched, setTouched] = useState(false)

  const memberIds = members.map((m) => m.id)
  const payerId = memberIds.includes(chosenPayerId) ? chosenPayerId : (members[0]?.id ?? '')
  const participants = memberIds.filter((id) => !excludedIds.includes(id))

  const parsedAmount = parseAmount(amount)
  const errors = {
    payer: payerId ? '' : 'Сначала добавьте участников',
    amount: Number.isFinite(parsedAmount) && parsedAmount > 0 ? '' : 'Введите сумму больше нуля',
    participants: participants.length > 0 ? '' : 'Выберите, за кого платили',
  }
  const isValid = !errors.payer && !errors.amount && !errors.participants

  const toggleParticipant = (id) =>
    setExcludedIds((current) => (current.includes(id) ? current.filter((p) => p !== id) : [...current, id]))

  const submit = (event) => {
    event.preventDefault()
    setTouched(true)
    if (!isValid) return
    onAdd({
      payerId,
      amount: Math.round(parsedAmount * 100) / 100,
      description: description.trim(),
      participantIds: participants,
    })
    // Плательщика и участников оставляем — удобно вводить несколько чеков подряд
    setAmount('')
    setDescription('')
    setTouched(false)
  }

  return (
    <Card>
      <CardHeader icon={Receipt} title="Новая трата" subtitle="Кто платил, сколько и за кого" />

      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Кто платил" htmlFor="expense-payer" error={touched && errors.payer}>
            <Select
              id="expense-payer"
              value={payerId}
              onChange={(event) => setPayerId(event.target.value)}
              disabled={members.length === 0}
            >
              {members.length === 0 && <option value="">Нет участников</option>}
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Сумма" htmlFor="expense-amount" error={touched && errors.amount}>
            <div className="relative">
              <input
                id="expense-amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0,00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                className={`${inputClass} pr-10`}
              />
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted">₽</span>
            </div>
          </Field>
        </div>

        <Field label="Описание" htmlFor="expense-description" hint="Необязательно">
          <input
            id="expense-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Например: ужин, такси, продукты"
            maxLength={80}
            className={inputClass}
          />
        </Field>

        <Field
          label="За кого платили"
          error={touched && errors.participants}
          hint={members.length > 0 ? `Выбрано ${participants.length} из ${members.length}` : undefined}
        >
          {members.length === 0 ? (
            <p className="text-sm text-muted">Добавьте участников выше, чтобы отметить, за кого платили.</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {members.map((m, index) => {
                  const checked = participants.includes(m.id)
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => toggleParticipant(m.id)}
                      className={`flex cursor-pointer items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3 text-sm font-semibold transition-all duration-200 active:scale-95 ${focusRing} ${
                        checked
                          ? 'border-accent/60 bg-accent-soft text-fg'
                          : 'border-line bg-surface-2 text-muted hover:border-muted hover:text-fg'
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
                          checked ? 'border-accent bg-accent text-accent-fg' : 'border-muted'
                        }`}
                      >
                        {checked && <Check className="h-3.5 w-3.5" strokeWidth={3.5} />}
                      </span>
                      <Avatar name={m.name} seed={index} size="sm" />
                      {m.name}
                    </button>
                  )
                })}
              </div>
              <div className="mt-3 flex gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setExcludedIds([])}
                  disabled={participants.length === members.length}
                >
                  Все
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setExcludedIds(memberIds)}
                  disabled={participants.length === 0}
                >
                  Сбросить
                </Button>
              </div>
            </>
          )}
        </Field>

        <Button type="submit" size="lg" className="w-full" disabled={members.length === 0}>
          <Plus className="h-5 w-5" /> Добавить трату
        </Button>
      </form>
    </Card>
  )
}
