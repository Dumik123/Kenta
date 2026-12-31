/**
 * Математика сплиттера чеков.
 * Внутри всё считается в копейках (целые числа), чтобы не накапливать ошибки округления.
 */

export const toCents = (value) => Math.round((Number(value) || 0) * 100)
export const fromCents = (cents) => cents / 100

/**
 * Делит сумму поровну на n частей так, чтобы части в сумме давали ровно сумму.
 * «Лишние» копейки раздаются по одной первым участникам списка.
 *
 * @param {number} totalCents
 * @param {number} n
 * @returns {number[]}
 */
export function splitEvenly(totalCents, n) {
  if (!Number.isFinite(totalCents) || n <= 0) return []
  const base = Math.floor(totalCents / n)
  const remainder = totalCents - base * n
  return Array.from({ length: n }, (_, index) => base + (index < remainder ? 1 : 0))
}

/**
 * Жадный алгоритм: самые крупные должники отдают самым крупным кредиторам.
 * Даёт минимальное число переводов в подавляющем большинстве случаев.
 *
 * @param {Map<string, number>} balances — id участника → баланс в копейках (+ должен получить, − должен отдать)
 * @returns {{ from: string, to: string, amount: number }[]} — переводы в копейках
 */
export function settleDebts(balances) {
  const debtors = []
  const creditors = []
  for (const [id, balance] of balances) {
    if (balance < 0) debtors.push({ id, amount: -balance })
    else if (balance > 0) creditors.push({ id, amount: balance })
  }
  const byAmountDesc = (a, b) => b.amount - a.amount
  debtors.sort(byAmountDesc)
  creditors.sort(byAmountDesc)

  const transfers = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].amount, creditors[j].amount)
    if (amount > 0) transfers.push({ from: debtors[i].id, to: creditors[j].id, amount })
    debtors[i].amount -= amount
    creditors[j].amount -= amount
    if (debtors[i].amount === 0) i++
    if (creditors[j].amount === 0) j++
  }
  return transfers
}

/**
 * Главная функция: по участникам и чекам считает, кто сколько заплатил,
 * сколько должен и кому переводить.
 *
 * @param {{ id: string, name: string }[]} members
 * @param {{ id?: string, payerId: string, amount: number, description?: string, participantIds: string[] }[]} expenses
 */
export function computeSplit(members = [], expenses = []) {
  const memberIds = new Set(members.map((m) => m.id))
  const nameOf = new Map(members.map((m) => [m.id, m.name]))
  const paid = new Map()
  const share = new Map()
  members.forEach((m) => {
    paid.set(m.id, 0)
    share.set(m.id, 0)
  })

  let totalCents = 0
  let expenseCount = 0

  for (const expense of expenses) {
    if (!memberIds.has(expense.payerId)) continue
    const amountCents = toCents(expense.amount)
    if (amountCents <= 0) continue
    const participants = [...new Set((expense.participantIds ?? []).filter((id) => memberIds.has(id)))]
    if (participants.length === 0) continue

    expenseCount++
    totalCents += amountCents
    paid.set(expense.payerId, paid.get(expense.payerId) + amountCents)
    const parts = splitEvenly(amountCents, participants.length)
    participants.forEach((id, index) => share.set(id, share.get(id) + parts[index]))
  }

  const balanceCents = new Map()
  const perMember = members.map((m) => {
    const paidCents = paid.get(m.id)
    const shareCents = share.get(m.id)
    const balance = paidCents - shareCents
    balanceCents.set(m.id, balance)
    return {
      id: m.id,
      name: m.name,
      paid: fromCents(paidCents),
      share: fromCents(shareCents),
      balance: fromCents(balance),
    }
  })

  const settlements = settleDebts(balanceCents).map((t) => ({
    from: t.from,
    fromName: nameOf.get(t.from),
    to: t.to,
    toName: nameOf.get(t.to),
    amount: fromCents(t.amount),
  }))

  return {
    total: fromCents(totalCents),
    expenseCount,
    perMember,
    settlements,
    // Все в расчёте: чеки есть, а переводить некому ничего не нужно
    isSettled: expenseCount > 0 && settlements.length === 0,
  }
}
