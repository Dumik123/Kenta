/*
 * Цветовая математика для акцента: контраст, смешивание, прозрачность.
 * Формулы относительной яркости и контраста — из WCAG.
 * Чистые функции без DOM, поэтому их можно гонять в тестах под Node.
 */

const WHITE = { r: 255, g: 255, b: 255 }
const INK = { r: 15, g: 17, b: 21 } // почти чёрный — текст на светлых кнопках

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
 * Затемняет цвет на светлом фоне или осветляет на тёмном — шагами,
 * пока контраст с фоном не станет не меньше min. Если контраст уже достаточный, возвращает цвет как есть.
 */
export function ensureContrast(color, background, min) {
  const toward = relativeLuminance(background) >= 0.5 ? INK : WHITE
  for (let amount = 0; amount < 1; amount += 0.04) {
    const candidate = mix(color, toward, amount)
    if (contrastRatio(candidate, background) >= min) return candidate
  }
  return toward
}

/**
 * Текст на акцентной кнопке: белый, если он различим (контраст ≥ 3 — так же подобраны родные темы),
 * иначе почти чёрный.
 */
export function readableInk(color) {
  return contrastRatio(color, WHITE) >= 3 ? WHITE : INK
}

/**
 * Полный набор переменных акцента для одного цвета:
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
