import assert from 'node:assert/strict'
import test from 'node:test'
import {
  contrastRatio,
  deriveAccent,
  ensureContrast,
  mix,
  normalizeHex,
  parseHex,
  readableInk,
  relativeLuminance,
  toHex,
  withAlpha,
} from './color.js'
import { THEMES } from './themes.js'

const hex = (value) => parseHex(value)
const DARK = { surface: '#121418', dark: true }
const LIGHT = { surface: '#ffffff', dark: false }

test('parseHex / toHex: полный и короткий_hex, регистр и мусор', () => {
  assert.deepEqual(parseHex('#3ef08a'), { r: 62, g: 240, b: 138 })
  assert.deepEqual(parseHex('3F8'), { r: 51, g: 255, b: 136 })
  assert.deepEqual(parseHex('#A3E635'), { r: 163, g: 230, b: 53 })
  assert.equal(toHex({ r: 62, g: 240, b: 138 }), '#3ef08a')
  for (const bad of ['', '#12', '#12345', '#1234567', 'red', null, undefined, 42]) {
    assert.equal(parseHex(bad), null, `«${bad}» не должен парситься`)
  }
})

test('normalizeHex: приводит к #rrggbb в нижнем регистре или даёт null', () => {
  assert.equal(normalizeHex('#3F8'), '#33ff88')
  assert.equal(normalizeHex('#ABCDEF'), '#abcdef')
  assert.equal(normalizeHex('не цвет'), null)
  assert.equal(normalizeHex(null), null)
  assert.equal(normalizeHex(123), null)
})

test('яркость и контраст: эталоны WCAG', () => {
  assert.equal(relativeLuminance(hex('#000000')), 0)
  assert.equal(relativeLuminance(hex('#ffffff')), 1)
  assert.ok(Math.abs(contrastRatio(hex('#ffffff'), hex('#000000')) - 21) < 1e-9)
  assert.ok(Math.abs(contrastRatio(hex('#767676'), hex('#ffffff')) - 4.54) < 0.01)
})

test('mix и withAlpha', () => {
  assert.deepEqual(mix(hex('#000000'), hex('#ffffff'), 0.5), { r: 128, g: 128, b: 128 })
  assert.deepEqual(mix(hex('#3ef08a'), hex('#ffffff'), 0), hex('#3ef08a'))
  assert.equal(withAlpha(hex('#3ef08a'), 0.14), 'rgb(62 240 138 / 0.14)')
})

test('readableInk: повторяет выбор родных тем — белый на изумруде и малиновом, почти чёрный на зелёном и фиолетовом', () => {
  assert.equal(readableInk(hex('#059669')).g, 255) // светлая: белый на изумрудном
  assert.equal(readableInk(hex('#f43f5e')).g, 255) // сакура: белый на малиновом
  assert.equal(readableInk(hex('#3ef08a')).g, 17) // дарк: почти чёрный на неоново-зелёном
  assert.equal(readableInk(hex('#b98cff')).g, 17) // неон: почти чёрный на фиолетовом
  assert.equal(readableInk(hex('#1e3a8a')).g, 255) // тёмно-синий — различим только белый
})

test('ensureContrast: достаточно контрастный цвет не меняется', () => {
  assert.deepEqual(ensureContrast(hex('#3ef08a'), hex('#121418'), 4.5), hex('#3ef08a'))
  assert.deepEqual(ensureContrast(hex('#047857'), hex('#ffffff'), 4.5), hex('#047857'))
})

test('ensureContrast: жёлтый на белом темнеет до нужного контраста, на тёмном — остаётся', () => {
  const onWhite = ensureContrast(hex('#facc15'), hex('#ffffff'), 4.5)
  assert.ok(contrastRatio(onWhite, hex('#ffffff')) >= 4.5)
  assert.deepEqual(ensureContrast(hex('#facc15'), hex('#121418'), 4.5), hex('#facc15'))
})

test('ensureContrast: тёмно-синий на тёмном фоне осветляется', () => {
  const navy = ensureContrast(hex('#1e3a8a'), hex('#121418'), 3)
  assert.ok(contrastRatio(navy, hex('#121418')) >= 3)
  assert.ok(relativeLuminance(navy) > relativeLuminance(hex('#1e3a8a')))
})

test('deriveAccent: родной зелёный тёмной темы проходит без изменений', () => {
  const vars = deriveAccent('#3ef08a', DARK)
  assert.equal(vars.accent, '#3ef08a')
  assert.equal(vars.accentText, '#3ef08a')
  assert.equal(vars.accentFg, '#0f1115')
  assert.equal(vars.accentSoft, 'rgb(62 240 138 / 0.14)')
  assert.equal(vars.glow, 'rgb(62 240 138 / 0.45)')
})

test('deriveAccent: любой цвет даёт читаемый набор и на тёмной, и на светлой теме', () => {
  const palette = [
    '#facc15',
    '#a3e635',
    '#38bdf8',
    '#b98cff',
    '#f472b6',
    '#fb7185',
    '#fb923c',
    '#1e3a8a',
    '#000000',
    '#ffffff',
  ]
  for (const theme of [DARK, LIGHT]) {
    const surface = hex(theme.surface)
    for (const color of palette) {
      const vars = deriveAccent(color, theme)
      const label = `${color} на ${theme.surface}`
      assert.ok(contrastRatio(hex(vars.accent), surface) >= 3, `${label}: заливка должна быть видна`)
      assert.ok(contrastRatio(hex(vars.accentText), surface) >= 4.5, `${label}: текст должен читаться`)
      assert.ok(
        contrastRatio(hex(vars.accentFg), hex(vars.accent)) >= 3,
        `${label}: текст на кнопке должен быть различим`,
      )
    }
  }
})

test('deriveAccent: небесный на белом темнеет до 3:1, на тёмном остаётся как есть; свечение на светлом слабее', () => {
  const onLight = deriveAccent('#38bdf8', LIGHT)
  assert.notEqual(onLight.accent, '#38bdf8')
  assert.ok(contrastRatio(hex(onLight.accent), hex('#ffffff')) >= 3)
  assert.ok(onLight.glow.endsWith('/ 0.3)'))

  const onDark = deriveAccent('#38bdf8', DARK)
  assert.equal(onDark.accent, '#38bdf8')
  assert.equal(onDark.glow, 'rgb(56 189 248 / 0.45)')
})

test('deriveAccent: мусорный hex даёт null', () => {
  assert.equal(deriveAccent('синий', DARK), null)
  assert.equal(deriveAccent('#3ef08a', { surface: 'nope', dark: true }), null)
})

test('все базовые темы: акцент виден на карточке, идентификаторы не повторяются', () => {
  const ids = THEMES.map((theme) => theme.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const theme of THEMES) {
    assert.ok(contrastRatio(hex(theme.accent), hex(theme.surface)) >= 3, `${theme.name}: акцент сливается с фоном`)
  }
})
