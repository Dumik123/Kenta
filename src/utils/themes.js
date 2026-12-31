/**
 * Темы — единственный источник цветов приложения.
 * Тема — просто набор цветов; App превращает его в CSS-переменные и пишет инлайн-стилем на <html>.
 * Встроенные темы задают все оттенки вручную, для своей темы достаточно четырёх основных цветов.
 */
// С расширением: этот файл импортируют тесты под Node
import { deriveAccent, expandColors, normalizeHex } from './color.js'

/** Четыре цвета, которые правит редактор тем */
export const BASE_COLOR_KEYS = ['bg', 'surface', 'fg', 'accent']
export const MAX_CUSTOM_THEMES = 12
export const MAX_THEME_NAME = 24

export const BUILTIN_THEMES = [
  {
    id: 'dark',
    name: 'Дарк',
    description: 'Графит и неоново-зелёный',
    colors: {
      bg: '#0a0b0d',
      surface: '#121418',
      surface2: '#1b1e25',
      line: '#262a33',
      fg: '#eceef1',
      muted: '#8e949f',
      danger: '#ff5d73',
      accent: '#3ef08a',
      accentFg: '#06281a',
      accentText: '#3ef08a',
      accentSoft: 'rgb(62 240 138 / 0.14)',
      glow: 'rgb(62 240 138 / 0.4)',
    },
  },
  {
    id: 'neon',
    name: 'Неон',
    description: 'Глубокий чёрный и неоново-фиолетовый',
    colors: {
      bg: '#06060a',
      surface: '#0e0e16',
      surface2: '#171723',
      line: '#262638',
      fg: '#efecff',
      muted: '#8f8ba8',
      danger: '#ff4d8d',
      accent: '#b98cff',
      accentFg: '#150a2e',
      accentText: '#c4a6ff',
      accentSoft: 'rgb(185 140 255 / 0.16)',
      glow: 'rgb(185 140 255 / 0.6)',
    },
  },
  {
    id: 'ocean',
    name: 'Океан',
    description: 'Глубокий синий и небесно-голубой',
    colors: {
      bg: '#06121f',
      surface: '#0d1b2e',
      surface2: '#14263d',
      line: '#1f3550',
      fg: '#e6eef8',
      muted: '#8a9bb0',
      danger: '#ff5d73',
      accent: '#38bdf8',
      accentFg: '#04223a',
      accentText: '#7dd3fc',
      accentSoft: 'rgb(56 189 248 / 0.14)',
      glow: 'rgb(56 189 248 / 0.45)',
    },
  },
  {
    id: 'sunset',
    name: 'Закат',
    description: 'Тёплая ночь и оранжевый',
    colors: {
      bg: '#150d12',
      surface: '#1f1319',
      surface2: '#2b1a22',
      line: '#3d2630',
      fg: '#f6ecef',
      muted: '#a3909a',
      danger: '#ff4d6d',
      accent: '#fb923c',
      accentFg: '#3a1a05',
      accentText: '#fdba74',
      accentSoft: 'rgb(251 146 60 / 0.15)',
      glow: 'rgb(251 146 60 / 0.45)',
    },
  },
  {
    id: 'light',
    name: 'Светлая',
    description: 'Светло-серый и изумрудный',
    colors: {
      bg: '#f3f4f6',
      surface: '#ffffff',
      surface2: '#eef0f3',
      line: '#e0e3e8',
      fg: '#121417',
      muted: '#6b7280',
      danger: '#e11d48',
      accent: '#059669',
      accentFg: '#ffffff',
      accentText: '#047857',
      accentSoft: 'rgb(5 150 105 / 0.12)',
      glow: 'rgb(5 150 105 / 0.3)',
    },
  },
  {
    id: 'sakura',
    name: 'Сакура',
    description: 'Нежно-розовая и малиновый',
    colors: {
      bg: '#fdf2f6',
      surface: '#ffffff',
      surface2: '#f7e8ee',
      line: '#ecd6df',
      fg: '#2b1a23',
      muted: '#7b6672',
      danger: '#e11d48',
      accent: '#f43f5e',
      accentFg: '#ffffff',
      accentText: '#be123c',
      accentSoft: 'rgb(244 63 94 / 0.12)',
      glow: 'rgb(244 63 94 / 0.3)',
    },
  },
]

export const DEFAULT_THEME_ID = 'dark'

/** Палитра готовых акцентов; свой цвет можно выбрать пипеткой в настройках */
export const ACCENTS = [
  { name: 'Зелёный', hex: '#3ef08a' },
  { name: 'Лайм', hex: '#a3e635' },
  { name: 'Небо', hex: '#38bdf8' },
  { name: 'Фиолетовый', hex: '#b98cff' },
  { name: 'Розовый', hex: '#f472b6' },
  { name: 'Коралл', hex: '#fb7185' },
  { name: 'Оранж', hex: '#fb923c' },
  { name: 'Жёлтый', hex: '#facc15' },
]

/** Тема по id среди встроенных и своих; незнакомый id — первая встроенная */
export function getTheme(id, themes = BUILTIN_THEMES) {
  return themes.find((theme) => theme.id === id) ?? BUILTIN_THEMES[0]
}

/** CSS-переменные темы (с выбранным акцентом, если он есть) и цветовая схема для <html> */
export function themeVars(theme, accentHex = null) {
  const colors = expandColors(theme?.colors) ?? expandColors(BUILTIN_THEMES[0].colors)
  const accent = accentHex ? deriveAccent(accentHex, colors) : null
  const vars = {
    '--bg': colors.bg,
    '--surface': colors.surface,
    '--surface-2': colors.surface2,
    '--line': colors.line,
    '--fg': colors.fg,
    '--muted': colors.muted,
    '--danger': colors.danger,
    '--accent': accent ? accent.accent : colors.accent,
    '--accent-fg': accent ? accent.accentFg : colors.accentFg,
    '--accent-text': accent ? accent.accentText : colors.accentText,
    '--accent-soft': accent ? accent.accentSoft : colors.accentSoft,
    '--glow': accent ? accent.glow : colors.glow,
  }
  return { colorScheme: colors.dark ? 'dark' : 'light', vars }
}

/** Проверяет свои темы, прочитанные из localStorage: мусор выбрасывает, имена обрезает */
export function sanitizeCustomThemes(value) {
  if (!Array.isArray(value)) return []
  return value.slice(0, MAX_CUSTOM_THEMES).flatMap((item) => {
    if (!item || typeof item.id !== 'string' || typeof item.name !== 'string' || !item.colors) return []
    const colors = {}
    for (const key of BASE_COLOR_KEYS) {
      const hex = normalizeHex(item.colors[key])
      if (!hex) return []
      colors[key] = hex
    }
    return [{ id: item.id, name: item.name.trim().slice(0, MAX_THEME_NAME), colors }]
  })
}
