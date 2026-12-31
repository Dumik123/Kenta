export const STORAGE_KEYS = {
  theme: 'squadhub:theme',
  accent: 'squadhub:accent',
  themeVars: 'squadhub:themeVars', // готовые CSS-переменные текущей темы — для стартового скрипта в index.html
  customThemes: 'squadhub:customThemes',
  tab: 'squadhub:tab',
  timer: 'squadhub:timer',
  pomodoro: 'squadhub:pomodoro', // длительности фокуса и перерывов
  stats: 'squadhub:stats', // фокус-сессии по дням
  notify: 'squadhub:notify', // уведомления о конце сессии
  tasks: 'squadhub:tasks',
  members: 'squadhub:members',
  expenses: 'squadhub:expenses',
  splitTombstones: 'squadhub:splitTombstones', // что удалено из расчёта — чтобы друзья не вернули удалённое
  room: 'squadhub:room', // код комнаты друзей
  profile: 'squadhub:profile', // имя, под которым вас видят друзья
  tracks: 'squadhub:tracks', // свои треки плеера
  player: 'squadhub:player', // состояние плеера
}

/** Здесь раньше лежали длительности таймера; переносим их в pomodoro при первом запуске */
export const LEGACY_DURATION_KEY = 'squadhub:durations'

/**
 * Читает значение из localStorage.
 * При ошибке парсинга или невалидном значении возвращает fallback.
 *
 * @param {string} key
 * @param {*} fallback
 * @param {(value: *) => *} [normalize] — проверка и приведение загруженного значения
 */
export function readStorage(key, fallback, normalize) {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return fallback
    const value = normalize ? normalize(JSON.parse(raw)) : JSON.parse(raw)
    return value === undefined || value === null ? fallback : value
  } catch {
    return fallback
  }
}

export function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* квота превышена или приватный режим — не критично */
  }
}

/** Все данные приложения одним объектом: { tasks: [...], members: [...], ... }. Пустые ключи пропускает */
export function readAllStorage() {
  const values = {}
  for (const [name, key] of Object.entries(STORAGE_KEYS)) {
    try {
      const raw = localStorage.getItem(key)
      if (raw !== null) values[name] = JSON.parse(raw)
    } catch {
      /* битый ключ просто не попадёт в копию */
    }
  }
  return values
}

/** Пишет значения по именам ключей: { tasks: [...], theme: 'dark' } */
export function writeAllStorage(values) {
  for (const [name, value] of Object.entries(values)) {
    if (name in STORAGE_KEYS) writeStorage(STORAGE_KEYS[name], value)
  }
}

export function clearAllData() {
  try {
    Object.values(STORAGE_KEYS).forEach((key) => localStorage.removeItem(key))
  } catch {
    /* ignore */
  }
}
