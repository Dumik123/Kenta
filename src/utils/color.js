/*
 * Цветовая математика: контраст, смешивание, HSV.
 * Формулы относительной яркости и контраста — из WCAG.
 * Чистые функции без DOM, поэтому их можно гонять в тестах под Node.
 */

const WHITE = { r: 255, g: 255, b: 255 }
const INK = { r: 15, g: 17, b: 21 } // почти чёрный — текст на светлых кнопках

/** Четыре цвета, из которых строится своя тема */
const BASE_KEYS = ['bg', 'surface', 'fg', 'accent']
const HEX_KEYS = [...BASE_KEYS, 'surface2', 'line', 'muted', 'danger', 'accentFg', 'accentText']

/** '#3ef08a' или '#3f8' → { r, g, b }; иначе null */
export function parseHex(input) {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(input ?? '').trim())
  if (!match) return null
  const hex = match[1]
  const full = hex.length === 3 ? [...hex].map((char) => char + char).join('') : hex
  const value = Number.parseInt(full, 16)
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 }
}

/** { r: 62, g: 240, b: 138 } → '#3ef08a' */
export function toHex({ r, g, b }) {
  return `#${[r, g, b].map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`
}

/** Любой ввод → '#rrggbb' в нижнем регистре или null (так проверяем сохранённое значение) */
export function normalizeHex(value) {
  const rgb = typeof value === 'string' ? parseHex(value) : null
  return rgb ? toHex(rgb) : null
}

/** Относительная яркость WCAG: 0 — чёрный, 1 — белый */
export function relativeLuminance({ r, g, b }) {
  const channel = (part) => {
    const srgb = part / 255
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/** Контраст WCAG: 1 — разницы нет, 21 — чёрный на белом */
export function contrastRatio(a, b) {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** Смешивает цвет с целевым: amount 0 — исходный цвет, 1 — целевой */
export function mix(color, target, amount) {
  const blend = (from, to) => Math.round(from + (to - from) * amount)
  return { r: blend(color.r, target.r), g: blend(color.g, target.g), b: blend(color.b, target.b) }
}

/** 'rgb(62 240 138 / 0.14)' — современная запись rgba */
export function withAlpha({ r, g, b }, alpha) {
  return `rgb(${r} ${g} ${b} / ${alpha})`
}

/**
 * Смешивает цвет с целевым шагами, пока контраст с фоном не станет не меньше min.
 * Если контраст уже достаточный, возвращает цвет как есть.
 * toward — с чем смешивать; по умолчанию на светлом фоне темнеет, на тёмном светлеет.
 */
export function ensureContrast(color, background, min, toward) {
  const target = toward ?? (relativeLuminance(background) >= 0.5 ? INK : WHITE)
  for (let amount = 0; amount < 1; amount += 0.04) {
    const candidate = mix(color, target, amount)
    if (contrastRatio(candidate, background) >= min) return candidate
  }
  return target
}

/**
 * Текст на акцентной кнопке: белый, если он различим (контраст ≥ 3 — так же подобраны встроенные темы),
 * иначе почти чёрный.
 */
export function readableInk(color) {
  return contrastRatio(color, WHITE) >= 3 ? WHITE : INK
}

/**
 * Полный набор оттенков акцента для одного цвета:
 * - accent     — заливка кнопок и кольцо таймера, должен быть виден на карточке (контраст ≥ 3)
 * - accentText — цвет текста-акцента, должен читаться (контраст ≥ 4.5)
 * - accentFg   — текст на акцентной кнопке
 * - accentSoft — полупрозрачная подложка, glow — свечение
 *
 * @param {string} hex — выбранный цвет
 * @param {{ surface: string, dark: boolean }} theme — базовая тема, под которую подбираем
 * @returns {object|null} null, если hex не распознан
 */
export function deriveAccent(hex, theme) {
  const base = parseHex(hex)
  const surface = parseHex(theme.surface)
  if (!base || !surface) return null
  const accent = ensureContrast(base, surface, 3)
  return {
    accent: toHex(accent),
    accentText: toHex(ensureContrast(base, surface, 4.5)),
    accentFg: toHex(readableInk(accent)),
    accentSoft: withAlpha(accent, 0.14),
    glow: withAlpha(accent, theme.dark ? 0.45 : 0.3),
  }
}

/** RGB → HSV: h 0–360, s и v 0–1 */
export function toHsv({ r, g, b }) {
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  const delta = max - min
  let h = 0
  if (delta > 0) {
    if (max === r / 255) h = ((g - b) / 255 / delta) % 6
    else if (max === g / 255) h = (b - r) / 255 / delta + 2
    else h = (r - g) / 255 / delta + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h, s: max === 0 ? 0 : delta / max, v: max }
}

/** HSV → RGB */
export function fromHsv({ h, s, v }) {
  const c = v * s
  const sector = (((h % 360) + 360) % 360) / 60
  const x = c * (1 - Math.abs((sector % 2) - 1))
  const [r1, g1, b1] =
    sector < 1
      ? [c, x, 0]
      : sector < 2
        ? [x, c, 0]
        : sector < 3
          ? [0, c, x]
          : sector < 4
            ? [0, x, c]
            : sector < 5
              ? [x, 0, c]
              : [c, 0, x]
  const m = v - c
  return { r: Math.round((r1 + m) * 255), g: Math.round((g1 + m) * 255), b: Math.round((b1 + m) * 255) }
}

/**
 * Дополняет набор цветов темы до полного и добавляет признак dark (тёмная ли тема).
 * Встроенные темы задают все оттенки сами; для своей темы достаточно четырёх основных цветов —
 * линии, приглушённый текст и оттенки акцента выводятся из них.
 *
 * @returns {object|null} null, если нет хотя бы одного основного цвета
 */
export function expandColors(input) {
  if (!input || typeof input !== 'object') return null
  const base = {}
  for (const key of BASE_KEYS) {
    const hex = normalizeHex(input[key])
    if (!hex) return null
    base[key] = hex
  }
  const bg = parseHex(base.bg)
  const surface = parseHex(base.surface)
  const fg = parseHex(base.fg)
  const dark = relativeLuminance(bg) < 0.5

  // Начинаем с выведенных значений, потом заменяем теми, что тема задала явно
  const derived = deriveAccent(base.accent, { surface: base.surface, dark })
  for (const key of HEX_KEYS) {
    const hex = normalizeHex(input[key])
    if (hex) derived[key] = hex
  }
  for (const key of ['accentSoft', 'glow']) {
    if (typeof input[key] === 'string' && input[key].startsWith('rgb(')) derived[key] = input[key]
  }

  return {
    ...derived,
    surface2: normalizeHex(input.surface2) ?? toHex(mix(surface, fg, 0.06)),
    line: normalizeHex(input.line) ?? toHex(mix(surface, fg, 0.14)),
    // Приглушённый текст — цвет текста, подмешанный к фону карточки, но не ниже порога читаемости
    muted: normalizeHex(input.muted) ?? toHex(ensureContrast(mix(surface, fg, 0.6), surface, 4.5, fg)),
    danger: normalizeHex(input.danger) ?? (dark ? '#ff5d73' : '#e11d48'),
    dark,
  }
}
