/**
 * Базовые темы — единственный источник списка.
 * Сами цвета лежат в index.css (CSS-переменные на [data-theme="..."]),
 * здесь — то, что нужно JavaScript: настройки, превью и данные для подбора акцента.
 */
export const THEMES = [
  {
    id: 'dark',
    name: 'Дарк',
    description: 'Графит и неоново-зелёный',
    dark: true,
    browserColor: '#0a0b0d', // meta theme-color — красит рамку браузера
    surface: '#121418', // фон карточек: от него считается контраст акцента
    accent: '#3ef08a', // родной акцент темы
    preview: { bg: '#0a0b0d', bar: '#1b1e25', fg: '#eceef1' },
  },
  {
    id: 'neon',
    name: 'Неон',
    description: 'Глубокий чёрный и неоново-фиолетовый',
    dark: true,
    browserColor: '#06060a',
    surface: '#0e0e16',
    accent: '#b98cff',
    preview: { bg: '#06060a', bar: '#171723', fg: '#efecff' },
  },
  {
    id: 'ocean',
    name: 'Океан',
    description: 'Глубокий синий и небесно-голубой',
    dark: true,
    browserColor: '#06121f',
    surface: '#0d1b2e',
    accent: '#38bdf8',
    preview: { bg: '#06121f', bar: '#14263d', fg: '#e6eef8' },
  },
  {
    id: 'sunset',
    name: 'Закат',
    description: 'Тёплая ночь и оранжевый',
    dark: true,
    browserColor: '#150d12',
    surface: '#1f1319',
    accent: '#fb923c',
    preview: { bg: '#150d12', bar: '#2b1a22', fg: '#f6ecef' },
  },
  {
    id: 'light',
    name: 'Светлая',
    description: 'Светло-серый и изумрудный',
    dark: false,
    browserColor: '#f3f4f6',
    surface: '#ffffff',
    accent: '#059669',
    preview: { bg: '#f3f4f6', bar: '#eef0f3', fg: '#121417' },
  },
  {
    id: 'sakura',
    name: 'Сакура',
    description: 'Нежно-розовая и малиновый',
    dark: false,
    browserColor: '#fdf2f6',
    surface: '#ffffff',
    accent: '#f43f5e',
    preview: { bg: '#fdf2f6', bar: '#f7e8ee', fg: '#2b1a23' },
  },
]

export const DEFAULT_THEME_ID = 'dark'

/** Тема по id; незнакомый id — первая в списке */
export function getTheme(id) {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0]
}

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
