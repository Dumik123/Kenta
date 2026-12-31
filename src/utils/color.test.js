import assert from 'node:assert/strict'
import test from 'node:test'
import {
  contrastRatio,
  deriveAccent,
  ensureContrast,
  expandColors,
  fromHsv,
  mix,
  normalizeHex,
  parseHex,
  readableInk,
  relativeLuminance,
  toHex,
  toHsv,
  withAlpha,
} from './color.js'
import { BUILTIN_THEMES, getTheme, sanitizeCustomThemes, themeVars } from './themes.js'

const hex = (value) => parseHex(value)
const DARK = { surface: '#121418', dark: true }
const LIGHT = { surface: '#ffffff', dark: false }

const MY_THEME = {
  id: 'c1',
  name: 'Ночь',
  colors: { bg: '#101820', surface: '#1a2430', fg: '#e8eef2', accent: '#38bdf8' },
}

test('parseHex / toHex: полный и короткий hex, регистр и мусор', () => {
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

test('HSV: эталоны и круговой проход RGB → HSV → RGB', () => {
  assert.deepEqual(toHsv(hex('#ffffff')), { h: 0, s: 0, v: 1 })
  assert.deepEqual(toHsv(hex('#000000')), { h: 0, s: 0, v: 0 })
  assert.deepEqual(toHsv(hex('#ff0000')), { h: 0, s: 1, v: 1 })
  assert.deepEqual(toHsv(hex('#00ff00')), { h: 120, s: 1, v: 1 })
  assert.deepEqual(fromHsv({ h: 240, s: 1, v: 1 }), { r: 0, g: 0, b: 255 })
  for (const color of ['#3ef08a', '#b98cff', '#facc15', '#38bdf8', '#1e3a8a', '#8a9bb0', '#f472b6', '#101820']) {
    const back = fromHsv(toHsv(hex(color)))
    assert.ok(Math.abs(back.r - hex(color).r) <= 1, `${color}: r`)
    assert.ok(Math.abs(back.g - hex(color).g) <= 1, `${color}: g`)
    assert.ok(Math.abs(back.b - hex(color).b) <= 1, `${color}: b`)
  }
})

test('readableInk: повторяет выбор встроенных тем — белый на изумруде и малиновом, почти чёрный на зелёном и фиолетовом', () => {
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

test('ensureContrast: тёмно-синий на тёмном фоне осветляется; toward задаёт, с чем смешивать', () => {
  const navy = ensureContrast(hex('#1e3a8a'), hex('#121418'), 3)
  assert.ok(contrastRatio(navy, hex('#121418')) >= 3)
  assert.ok(relativeLuminance(navy) > relativeLuminance(hex('#1e3a8a')))
  const towardText = ensureContrast(hex('#555555'), hex('#121418'), 4.5, hex('#eceef1'))
  assert.ok(contrastRatio(towardText, hex('#121418')) >= 4.5)
  assert.ok(towardText.r > 0x55, 'должен сместиться к светлому тексту, а не к белому')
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

test('expandColors: четыре цвета своей темы разворачиваются в полный читаемый набор', () => {
  const colors = expandColors(MY_THEME.colors)
  const surface = hex(colors.surface)
  assert.equal(colors.dark, true)
  assert.equal(colors.accent, '#38bdf8')
  assert.notEqual(colors.surface2, colors.surface, 'вторая поверхность должна отличаться от карточки')
  assert.notEqual(colors.line, colors.surface, 'линии должны быть видны')
  assert.ok(contrastRatio(hex(colors.muted), surface) >= 4.5, 'приглушённый текст должен читаться')
  assert.ok(contrastRatio(hex(colors.accentText), surface) >= 4.5)
  assert.equal(colors.danger, '#ff5d73')

  const light = expandColors({ bg: '#fff8ec', surface: '#ffffff', fg: '#2a2118', accent: '#c2410c' })
  assert.equal(light.dark, false)
  assert.equal(light.danger, '#e11d48')
  assert.ok(contrastRatio(hex(light.muted), hex('#ffffff')) >= 4.5)
})

test('expandColors: неполный набор даёт null', () => {
  assert.equal(expandColors(null), null)
  assert.equal(expandColors({ bg: '#101820' }), null)
  assert.equal(expandColors({ ...MY_THEME.colors, accent: 'синий' }), null)
  assert.equal(expandColors({ ...MY_THEME.colors, surface: 42 }), null)
})

test('встроенные темы: значения переехали из CSS без потерь и остаются читаемыми', () => {
  const ids = BUILTIN_THEMES.map((theme) => theme.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const theme of BUILTIN_THEMES) {
    const colors = expandColors(theme.colors)
    const { vars, colorScheme } = themeVars(theme)
    assert.equal(vars['--bg'], theme.colors.bg, `${theme.name}: --bg`)
    assert.equal(vars['--glow'], theme.colors.glow, `${theme.name}: --glow`)
    assert.equal(vars['--accent-fg'], theme.colors.accentFg, `${theme.name}: --accent-fg`)
    assert.equal(vars['--accent-text'], theme.colors.accentText, `${theme.name}: --accent-text`)
    assert.equal(colorScheme, colors.dark ? 'dark' : 'light')
    const label = theme.name
    assert.ok(contrastRatio(hex(colors.fg), hex(colors.bg)) >= 4.5, `${label}: текст на фоне`)
    assert.ok(contrastRatio(hex(colors.muted), hex(colors.surface)) >= 4.5, `${label}: приглушённый текст`)
    assert.ok(contrastRatio(hex(colors.accent), hex(colors.surface)) >= 3, `${label}: акцент сливается с карточкой`)
    assert.ok(contrastRatio(hex(colors.accentText), hex(colors.surface)) >= 4.5, `${label}: текст-акцент`)
  }
})

test('themeVars: акцент из палитры перекрывает акцент темы, остальное не трогает', () => {
  const neon = getTheme('neon')
  const native = themeVars(neon)
  const overridden = themeVars(neon, '#38bdf8')
  assert.equal(overridden.vars['--accent'], '#38bdf8')
  assert.equal(overridden.vars['--bg'], native.vars['--bg'])
  assert.equal(overridden.vars['--surface'], native.vars['--surface'])
  assert.equal(overridden.vars['--fg'], native.vars['--fg'])
})

test('themeVars: своей теме хватает четырёх цветов; на мусор отвечает встроенной Дарк', () => {
  const { vars, colorScheme } = themeVars(MY_THEME)
  assert.equal(vars['--bg'], '#101820')
  assert.equal(vars['--accent'], '#38bdf8')
  assert.equal(colorScheme, 'dark')
  assert.equal(themeVars(null).vars['--bg'], BUILTIN_THEMES[0].colors.bg)
})

test('getTheme: ищет среди встроенных и своих, незнакомый id откатывается к Дарк', () => {
  const all = [...BUILTIN_THEMES, MY_THEME]
  assert.equal(getTheme('c1', all), MY_THEME)
  assert.equal(getTheme('sakura', all).id, 'sakura')
  assert.equal(getTheme('nope', all).id, 'dark')
  assert.equal(getTheme('nope').id, 'dark')
})

test('sanitizeCustomThemes: мусор выбрасывает, hex приводит, имена обрезает', () => {
  assert.deepEqual(sanitizeCustomThemes(null), [])
  assert.deepEqual(sanitizeCustomThemes({}), [])
  assert.deepEqual(sanitizeCustomThemes('nope'), [])
  const valid = { id: 'a', name: '  Моя тема  ', colors: MY_THEME.colors }
  const list = sanitizeCustomThemes([
    valid,
    { id: 'b', name: 'Сломанная', colors: { bg: '#101820' } },
    { name: 'Без id', colors: MY_THEME.colors },
    null,
    { id: 'c', name: 'x'.repeat(60), colors: { ...MY_THEME.colors, accent: '#38BDF8' } },
  ])
  assert.equal(list.length, 2)
  assert.equal(list[0].name, 'Моя тема')
  assert.equal(list[1].name.length, 24)
  assert.equal(list[1].colors.accent, '#38bdf8')
})
