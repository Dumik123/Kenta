const moneyFormatter = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export const CURRENCY = '₽'

/** 1234.5 → "1 234,50 ₽"; при sign=true: "+1 234,50 ₽" / "−500,00 ₽" */
export function formatMoney(value, { sign = false } = {}) {
  const num = Number(value) || 0
  const body = `${moneyFormatter.format(Math.abs(num))}\u00a0${CURRENCY}`
  if (!sign || num === 0) return body
  return num > 0 ? `+${body}` : `−${body}`
}

/** 1499 → "24:59" */
export function formatTime(totalSeconds) {
  const seconds = Math.max(0, Math.round(totalSeconds))
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

/** 65 → "1:05" (для плеера) */
export function formatClock(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

/** Русская форма слова после числительного: plural(3, ['минута', 'минуты', 'минут']) → 'минуты' */
export function plural(count, forms) {
  const n = Math.abs(Number(count)) % 100
  const n1 = n % 10
  if (n > 10 && n < 20) return forms[2]
  if (n1 > 1 && n1 < 5) return forms[1]
  if (n1 === 1) return forms[0]
  return forms[2]
}

/** "анна петрова" → "АП", "Борис" → "Б" */
export function getInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return '?'
  return parts
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

const AVATAR_COLORS = [
  '#f97316',
  '#38bdf8',
  '#f43f5e',
  '#a3e635',
  '#fb7185',
  '#22d3ee',
  '#facc15',
  '#4ade80',
  '#c084fc',
  '#fb923c',
]

/**
 * Цвет аватара. По номеру участника — соседние никогда не повторяются;
 * по строке — стабильный хэш (для одинаковых цветов при одинаковых данных).
 */
export function avatarColor(seed) {
  if (typeof seed === 'number') return AVATAR_COLORS[Math.abs(Math.trunc(seed)) % AVATAR_COLORS.length]
  const str = String(seed)
  let hash = 0
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) | 0
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]
}

export function uid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** "1 500,50" / "1500.5" → 1500.5 (NaN, если это не число) */
export function parseAmount(input) {
  const normalized = String(input ?? '')
    .replace(/\s/g, '')
    .replace(',', '.')
  return normalized === '' ? NaN : Number(normalized)
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

/** Копирует текст в буфер обмена с запасным вариантом для незащищённых http */
export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* пробуем запасной способ ниже */
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

/** Готовый текст итогов для отправки в Telegram */
export function buildSettlementMessage(result) {
  const lines = ['🧾 SquadHub — расчёт по чекам', '']
  lines.push(`Всего потрачено: ${formatMoney(result.total)}`)
  lines.push(`Участников: ${result.perMember.length}, чеков: ${result.expenseCount}`, '')
  lines.push('Кто кому должен:')
  if (result.settlements.length === 0) {
    lines.push('🎉 Все в расчёте, никому ничего не должны')
  } else {
    result.settlements.forEach((t) => {
      lines.push(`• ${t.fromName} → ${t.toName}: ${formatMoney(t.amount)}`)
    })
  }
  lines.push('', 'Балансы:')
  result.perMember.forEach((m) => {
    lines.push(`• ${m.name}: ${formatMoney(m.balance, { sign: true })}`)
  })
  return lines.join('\n')
}
