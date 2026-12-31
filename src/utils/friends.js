/*
 * Друзья по P2P: коды комнат и приглашения, карточка «кто чем занят» и слияние общих чеков.
 * Чистые функции без DOM и без WebRTC — их гоняют тесты под Node.
 */
// С расширением: этот файл импортируют тесты под Node
import { dayStats, streak } from './stats.js'
import { sanitizeExpenses, sanitizeMembers } from './splitData.js'

/** Без 0, O, 1 и I — чтобы код в чате не прочитали с ошибкой */
export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const ROOM_CODE_LENGTH = 8
/** Идентификатор приложения в сети Trystero: у каждого приложения свой, чтобы чужие не попадали в наши комнаты */
export const APP_ID = 'squadhub-kenta'
export const NAME_LIMIT = 24
/** Больше этого из комнаты не принимаем — защита от мусорных сообщений */
export const ROOM_LIMITS = { members: 50, expenses: 500, tombstones: 5000 }
const MODES = ['focus', 'break', 'longBreak']

const ROOM_ERRORS = {
  timeout: 'Подключение заняло слишком много времени — проверьте интернет',
  'relay-failed': 'Не вышло подключиться к сети знакомств — проверьте интернет',
  'decrypt-failed': 'Этот код не подошёл — проверьте его ещё раз',
  'room-full': 'В комнате уже максимум людей',
  banned: 'Вас удалили из этой комнаты',
  'identity-failed': 'Браузер не смог создать ключи для подключения',
  'peer-connect-failed':
    'С одним из друзей не вышло соединиться напрямую — попробуйте другую сеть, например мобильный интернет',
  'handshake-failed': 'Один из друзей не ответил при подключении',
}

/** Случайный код комнаты: 8 знаков, примерно триллион комбинаций */
export function generateRoomCode(random = Math.random) {
  return Array.from(
    { length: ROOM_CODE_LENGTH },
    () => ROOM_ALPHABET[Math.floor(random() * ROOM_ALPHABET.length)],
  ).join('')
}

/** Превращает любую строку в код комнаты: «abcd efgh» → «ABCDEFGH». Не похож на код — null */
export function normalizeRoomCode(value) {
  const compact = String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
  if (compact.length !== ROOM_CODE_LENGTH || [...compact].some((char) => !ROOM_ALPHABET.includes(char))) return null
  return compact
}

export function formatRoomCode(code) {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}

/** Имя комнаты в сети Trystero: внутри своего приложения, чтобы не пересечься с чужими */
export function roomName(code) {
  return `squadhub:${code}`
}

/** Приглашение — ссылка с кодом после #, чтобы друг ничего не вводил руками */
export function inviteHash(code) {
  return `#room=${code}`
}

export function inviteCode(hash) {
  const match = /^#room=([A-Za-z0-9-]+)$/.exec(String(hash ?? ''))
  return match ? normalizeRoomCode(match[1]) : null
}

export function inviteUrl(origin, pathname, code) {
  return `${origin}${pathname}${inviteHash(code)}`
}

/** Имя, под которым вас видят друзья: одно-два слова без лишних пробелов */
export function sanitizeName(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, NAME_LIMIT) : ''
}

/**
 * Карточка для друзей: имя, что идёт на таймере и сколько сфокусировался сегодня.
 * В таймере смотрим только на работающий интервал — паузу друзьям не показываем.
 */
export function makePresence({ name, timer, stats, dateKey }) {
  const endsAt = timer ? Number(timer.endsAt) : NaN
  const running =
    Boolean(timer) &&
    timer.endsAt !== null &&
    timer.endsAt !== undefined &&
    MODES.includes(timer.mode) &&
    Number.isFinite(endsAt)
  const today = dayStats(stats, dateKey)
  return {
    name,
    mode: running ? timer.mode : null,
    endsAt: running ? endsAt : null,
    sessions: today.sessions,
    minutes: today.minutes,
    streak: streak(stats, dateKey),
    updatedAt: Date.now(),
  }
}

/** Чужую карточку проверяем: из сети может прийти что угодно */
export function sanitizePresence(value) {
  if (!value || typeof value !== 'object') return null
  const name = sanitizeName(value.name)
  const count = (number) => (Number.isFinite(number) && number >= 0 ? Math.floor(number) : 0)
  if (!name) return null
  const running = MODES.includes(value.mode) && Number.isFinite(Number(value.endsAt))
  return {
    name,
    mode: running ? value.mode : null,
    endsAt: running ? Number(value.endsAt) : null,
    sessions: count(Number(value.sessions)),
    minutes: count(Number(value.minutes)),
    streak: count(Number(value.streak)),
    updatedAt: count(Number(value.updatedAt)),
  }
}

/** Что писать у карточки: работающий интервал и сколько до его конца */
export function presenceStatus(presence, now = Date.now()) {
  if (!presence?.mode || presence.endsAt === null) return null
  const secondsLeft = Math.max(0, Math.ceil((presence.endsAt - now) / 1000))
  return secondsLeft > 0 ? { mode: presence.mode, secondsLeft } : null
}

/** Таблица результатов: кто сегодня сфокусировался больше всех */
export function rankFriends(list) {
  return [...list].sort(
    (a, b) => b.minutes - a.minutes || b.sessions - a.sessions || a.name.localeCompare(b.name, 'ru'),
  )
}

export function createTombstones() {
  return { members: [], expenses: [] }
}

const idList = (value, limit) =>
  [...new Set(Array.isArray(value) ? value.filter((id) => typeof id === 'string' && id) : [])].slice(-limit)

export function sanitizeTombstones(value) {
  const source = value && typeof value === 'object' ? value : {}
  return {
    members: idList(source.members, ROOM_LIMITS.tombstones),
    expenses: idList(source.expenses, ROOM_LIMITS.tombstones),
  }
}

/** Запоминает, что удалили: без этого удалённый чек вернётся от друга, у которого он ещё остался */
export function addTombstones(tombstones, { members = [], expenses = [] } = {}) {
  return {
    members: idList([...tombstones.members, ...members], ROOM_LIMITS.tombstones),
    expenses: idList([...tombstones.expenses, ...expenses], ROOM_LIMITS.tombstones),
  }
}

/** Снимок расчёта, который уходит в комнату и приходит из неё */
export function sanitizeSplit(value) {
  if (!value || typeof value !== 'object') return null
  const members = sanitizeMembers(value.members)
  const expenses = sanitizeExpenses(value.expenses)
  if (members.length > ROOM_LIMITS.members || expenses.length > ROOM_LIMITS.expenses) return null
  return { members, expenses, tombstones: sanitizeTombstones(value.tombstones) }
}

const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Сливает свой расчёт с присланным из комнаты.
 * Участников и чеки не редактируют — их только добавляют и удаляют, — поэтому достаточно объединить
 * списки и вычеркнуть удалённое (оно помнится в «надгробиях»). Одного и того же человека друзья могли
 * добавить по отдельности с разными id — склеиваем по имени.
 *
 * @returns {{ members: array, expenses: array, tombstones: object, changed: boolean }}
 *   changed — пришлось ли что-то поменять по сравнению со своим расчётом
 */
export function mergeSplits(local, remote) {
  const tombstones = addTombstones(local.tombstones ?? createTombstones(), remote.tombstones)
  const deadMembers = new Set(tombstones.members)
  const deadExpenses = new Set(tombstones.expenses)

  const localMembers = local.members.filter((member) => !deadMembers.has(member.id))
  const idByName = new Map(localMembers.map((member) => [member.name.trim().toLowerCase(), member.id]))
  const alias = new Map() // чужой id → наш id того же человека
  const joinedMembers = []
  for (const member of remote.members) {
    if (deadMembers.has(member.id)) continue
    const key = member.name.trim().toLowerCase()
    const known = idByName.get(key)
    if (known !== undefined) {
      alias.set(member.id, known)
      continue
    }
    idByName.set(key, member.id)
    joinedMembers.push(member)
  }
  const members = [...localMembers, ...joinedMembers]

  const memberIds = new Set(members.map((member) => member.id))
  const own = (id) => alias.get(id) ?? id
  const seen = new Set()
  const expenses = []
  for (const expense of [...local.expenses, ...remote.expenses]) {
    if (seen.has(expense.id) || deadExpenses.has(expense.id)) continue
    seen.add(expense.id)
    const payerId = own(expense.payerId)
    // Платил уже удалённый участник — чек без него не имеет смысла
    if (!memberIds.has(payerId)) continue
    const participantIds = [...new Set(expense.participantIds.map(own))].filter((id) => memberIds.has(id))
    expenses.push({ ...expense, payerId, participantIds })
  }
  // Один и тот же порядок у всех — чтобы чеки не прыгали после синхронизации
  expenses.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1))

  const changed =
    !sameList(members, local.members) ||
    !sameList(expenses, local.expenses) ||
    !sameList(tombstones, local.tombstones ?? createTombstones())
  return { members, expenses, tombstones, changed }
}

/** Человеческое описание ошибки комнаты из Trystero */
export function describeRoomError(error, fallback = 'Не удалось подключиться к комнате') {
  const code = error && typeof error === 'object' ? error.code : null
  if (ROOM_ERRORS[code]) return ROOM_ERRORS[code]
  const message = error && typeof error === 'object' && typeof error.message === 'string' ? error.message : ''
  return message || fallback
}
