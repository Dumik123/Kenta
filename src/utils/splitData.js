/*
 * Данные сплиттера — участники и чеки — в том виде, в каком они живут в localStorage.
 * Приведение к порядку нужно при каждом чтении: в хранилище может оказаться что угодно.
 */

export function sanitizeMembers(list) {
  if (!Array.isArray(list)) return []
  return list
    .filter((m) => m && typeof m.id === 'string' && typeof m.name === 'string')
    .map((m) => ({ id: m.id, name: m.name }))
}

export function sanitizeExpenses(list) {
  if (!Array.isArray(list)) return []
  return list
    .filter((e) => e && typeof e.id === 'string' && typeof e.payerId === 'string' && Array.isArray(e.participantIds))
    .map((e) => ({
      id: e.id,
      createdAt: Number(e.createdAt) || 0,
      payerId: e.payerId,
      amount: Number(e.amount) || 0,
      description: typeof e.description === 'string' ? e.description : '',
      participantIds: e.participantIds.filter((id) => typeof id === 'string'),
    }))
}
