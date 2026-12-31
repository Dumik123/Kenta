/*
 * Резервная копия: все данные приложения в одном JSON-файле и обратно.
 * Чистые функции — их гоняют тесты под Node.
 */
// С расширением: этот файл импортируют тесты под Node
import { pluralRu } from './helpers.js'
import { STORAGE_KEYS } from './storage.js'

const APP = 'squadhub'
export const BACKUP_VERSION = 1

/** Что показывать пользователю про содержимое копии; остальных ключей — «настройки» */
const COUNT_LABELS = {
  tasks: ['задача', 'задачи', 'задач'],
  members: ['участник', 'участника', 'участников'],
  expenses: ['чек', 'чека', 'чеков'],
  customThemes: ['своя тема', 'свои темы', 'своих тем'],
}
const SETTINGS_KEYS = ['theme', 'accent', 'pomodoro', 'notify', 'timer', 'stats']

/** Собирает файл из прочитанных значений хранилища: { members: [...], expenses: [...] } */
export function buildBackup(values, now = Date.now()) {
  const data = Object.fromEntries(
    Object.entries(values).filter(([name, value]) => name in STORAGE_KEYS && value !== undefined && value !== null),
  )
  return { app: APP, version: BACKUP_VERSION, exportedAt: now, data }
}

/**
 * Разбирает текст файла. Возвращает { ok: true, data, counts } или { ok: false, error }.
 * В data попадают только известные ключи — случайные поля из чужого файла игнорируются.
 */
export function parseBackup(text) {
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: 'Это не JSON-файл' }
  }
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    parsed.app !== APP ||
    typeof parsed.data !== 'object' ||
    parsed.data === null
  ) {
    return { ok: false, error: 'Это не резервная копия SquadHub' }
  }
  if (parsed.version !== BACKUP_VERSION) {
    return { ok: false, error: `Версия файла (${parsed.version ?? 'неизвестна'}) не поддерживается` }
  }
  const data = {}
  const counts = {}
  for (const [name, value] of Object.entries(parsed.data)) {
    if (!(name in STORAGE_KEYS) || value === undefined) continue
    data[name] = value
    counts[name] = Array.isArray(value)
      ? value.length
      : typeof value === 'object' && value !== null
        ? Object.keys(value).length
        : 1
  }
  return { ok: true, data, counts }
}

/** Краткое описание содержимого: "3 задачи · 2 участника · 5 чеков · настройки" */
export function describeBackup(counts) {
  const parts = Object.entries(COUNT_LABELS)
    .filter(([name]) => counts[name] > 0)
    .map(([name, forms]) => `${counts[name]} ${pluralRu(counts[name], forms)}`)
  if (SETTINGS_KEYS.some((name) => name in counts)) parts.push('настройки')
  return parts.join(' · ') || 'пустая копия'
}
