/*
 * Ссылка на расчёт: участники и чеки упаковываются в сам URL (после #), без всякого сервера.
 * Внутри — компактный JSON в base64: вместо длинных id — индексы участников.
 */
// С расширением: этот файл импортируют тесты под Node
import { uid } from './helpers.js'

const VERSION = 'v1'

/** Ограничения защищают от ссылок-мусора: слишком больших или с миллионом записей */
export const LIMITS = { members: 50, expenses: 500, payloadLength: 60_000, nameLength: 24, descriptionLength: 80 }

function toBase64Url(bytes) {
  let binary = ''
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(text) {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

/**
 * Собирает хеш вида "#split=..." по участникам и чекам.
 * Чеки, оплаченные уже удалённым участником, в ссылку не попадают.
 */
export function encodeSplit(members, expenses) {
  const indexOf = new Map(members.map((member, index) => [member.id, index]))
  const rows = expenses.flatMap((expense) => {
    const payer = indexOf.get(expense.payerId)
    if (payer === undefined) return []
    const participants = expense.participantIds.map((id) => indexOf.get(id)).filter((index) => index !== undefined)
    return [[payer, expense.amount, expense.description ?? '', participants, expense.createdAt ?? 0]]
  })
  const payload = [VERSION, members.map((member) => member.name), rows]
  return `#split=${toBase64Url(new TextEncoder().encode(JSON.stringify(payload)))}`
}

/** Расшифровывает хеш ссылки. Любая странность — null, а не исключение */
export function decodeSplit(hash) {
  const match = /^#split=([A-Za-z0-9_-]+)$/.exec(String(hash ?? ''))
  if (!match || match[1].length > LIMITS.payloadLength) return null
  try {
    const [version, names, rows] = JSON.parse(new TextDecoder().decode(fromBase64Url(match[1])))
    if (version !== VERSION || !Array.isArray(names) || !Array.isArray(rows)) return null
    if (names.length === 0 || names.length > LIMITS.members || rows.length > LIMITS.expenses) return null

    const members = names.map((name) => {
      if (typeof name !== 'string' || !name.trim() || name.length > LIMITS.nameLength) throw new Error('bad name')
      return { id: uid(), name: name.trim() }
    })
    const memberIndex = (value) => {
      if (!Number.isInteger(value) || value < 0 || value >= members.length) throw new Error('bad member index')
      return value
    }

    const expenses = rows.map((row) => {
      const [payer, amount, description, participants, createdAt] = Array.isArray(row) ? row : []
      const shares = [...new Set(participants)].map(memberIndex)
      if (!Number.isFinite(amount) || amount <= 0 || shares.length === 0) throw new Error('bad expense')
      return {
        id: uid(),
        createdAt: Number(createdAt) || 0,
        payerId: members[memberIndex(payer)].id,
        amount: Math.round(amount * 100) / 100,
        description: typeof description === 'string' ? description.slice(0, LIMITS.descriptionLength) : '',
        participantIds: shares.map((index) => members[index].id),
      }
    })
    return { members, expenses }
  } catch {
    return null
  }
}
