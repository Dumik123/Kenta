import { Check, Database, Flower2, Moon, Palette, Pipette, Sparkles, Sun, Sunset, Waves } from 'lucide-react'
import { clearAllData, readStorage, STORAGE_KEYS } from '../utils/storage'
import { ACCENTS, getTheme, THEMES } from '../utils/themes'
import { focusRing } from './styles'
import { Card, CardHeader, ConfirmButton } from './ui'

const THEME_ICONS = { dark: Moon, neon: Sparkles, ocean: Waves, sunset: Sunset, light: Sun, sakura: Flower2 }

const countStored = (key) => {
  const value = readStorage(key, [])
  return Array.isArray(value) ? value.length : 0
}

const SWATCH_RING = 'ring-2 ring-fg ring-offset-2 ring-offset-surface'

/** Кружок цвета в палитре акцента */
function Swatch({ name, color, selected, onSelect }) {
  return (
    <button
      type="button"
      title={name}
      aria-label={name}
      aria-pressed={selected}
      onClick={onSelect}
      className={`group flex cursor-pointer flex-col items-center gap-2 rounded-2xl p-2 transition-colors duration-200 ${focusRing} ${
        selected ? 'bg-accent-soft' : 'hover:bg-surface-2'
      }`}
    >
      <span
        className={`h-10 w-10 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.15)] transition-transform duration-200 group-hover:scale-110 ${
          selected ? SWATCH_RING : ''
        }`}
        style={{ backgroundColor: color }}
      />
      <span className="w-full truncate text-center text-xs font-semibold text-muted">{name}</span>
    </button>
  )
}

/** Пипетка: невидимый input[type="color"] лежит поверх кружка. Пока цвет не выбран, кружок — радуга */
function CustomSwatch({ value, selected, onChange }) {
  return (
    <label
      title="Свой цвет"
      className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl p-2 transition-colors duration-200 hover:bg-surface-2 ${
        selected ? 'bg-accent-soft' : ''
      }`}
    >
      <span
        className={`pointer-events-none relative flex h-10 w-10 items-center justify-center rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.15)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-surface`}
        style={
          selected
            ? { backgroundColor: value }
            : { background: 'conic-gradient(#f87171, #facc15, #4ade80, #38bdf8, #a78bfa, #f472b6, #f87171)' }
        }
      >
        <Pipette className="h-4 w-4 text-white drop-shadow-[0_1px_2px_rgb(0_0_0/0.7)]" />
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-label="Свой цвет акцента"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </span>
      <span className="w-full truncate text-center text-xs font-semibold text-muted">Свой</span>
    </label>
  )
}

export default function Settings({ theme, onThemeChange, accent, onAccentChange }) {
  const summary = [
    { label: 'задач', value: countStored(STORAGE_KEYS.tasks) },
    { label: 'участников', value: countStored(STORAGE_KEYS.members) },
    { label: 'чеков', value: countStored(STORAGE_KEYS.expenses) },
  ]

  const eraseEverything = () => {
    clearAllData()
    window.location.reload()
  }

  const nativeAccent = getTheme(theme).accent
  // Выбран цвет, которого нет в палитре, — значит его взяли пипеткой
  const customSelected = Boolean(accent) && !ACCENTS.some((item) => item.hex === accent)

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader icon={Palette} title="Цветовая тема" subtitle="Шесть тем — применяется сразу и запоминается" />
        <div className="grid gap-4 sm:grid-cols-3">
          {THEMES.map(({ id, name, description, preview, accent: ownAccent }) => {
            const active = theme === id
            const Icon = THEME_ICONS[id]
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => onThemeChange(id)}
                className={`cursor-pointer rounded-2xl border-2 p-4 text-left transition-all duration-300 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 ${
                  active ? 'border-accent shadow-[0_0_30px_-8px_var(--glow)]' : 'border-line hover:border-muted'
                }`}
              >
                {/* Мини-превью темы с текущим акцентом */}
                <div
                  aria-hidden
                  className="mb-4 overflow-hidden rounded-xl border"
                  style={{ backgroundColor: preview.bg, borderColor: preview.bar }}
                >
                  <div className="h-3" style={{ backgroundColor: preview.bar }} />
                  <div className="space-y-1.5 p-2.5">
                    <div className="h-2 w-3/4 rounded-full" style={{ backgroundColor: preview.fg, opacity: 0.9 }} />
                    <div className="h-2 w-1/2 rounded-full" style={{ backgroundColor: preview.fg, opacity: 0.4 }} />
                    <div className="mt-2 h-5 w-16 rounded-md" style={{ backgroundColor: accent ?? ownAccent }} />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Icon className="h-5 w-5 text-muted" />
                  <span className="text-lg font-bold">{name}</span>
                  {active && <Check className="ml-auto h-5 w-5 text-accent-text" strokeWidth={2.5} />}
                </div>
                <p className="mt-1 text-sm text-muted">{description}</p>
              </button>
            )
          })}
        </div>
      </Card>

      <Card>
        <CardHeader
          icon={Pipette}
          title="Акцент"
          subtitle="Цвет кнопок, прогресса и ссылок. Контраст подбирается под тему автоматически"
        />
        <div className="grid grid-cols-4 gap-1 sm:grid-cols-5 sm:gap-2">
          <Swatch name="Как у темы" color={nativeAccent} selected={!accent} onSelect={() => onAccentChange(null)} />
          {ACCENTS.map(({ name, hex }) => (
            <Swatch key={hex} name={name} color={hex} selected={accent === hex} onSelect={() => onAccentChange(hex)} />
          ))}
          <CustomSwatch value={accent ?? nativeAccent} selected={customSelected} onChange={onAccentChange} />
        </div>
      </Card>

      <Card>
        <CardHeader
          icon={Database}
          title="Данные"
          subtitle="Всё хранится локально в браузере (localStorage) и никуда не отправляется"
        />
        <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface-2/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">
            Сейчас сохранено:{' '}
            {summary.map((item, index) => (
              <span key={item.label}>
                {index > 0 && ' · '}
                <b className="text-fg">{item.value}</b> {item.label}
              </span>
            ))}
          </p>
          <ConfirmButton
            onConfirm={eraseEverything}
            title="Стереть все данные"
            confirmText="Точно стереть?"
            variant="danger"
            className="shrink-0"
          >
            Стереть все данные
          </ConfirmButton>
        </div>
      </Card>

      <p className="text-center text-sm text-muted">SquadHub · React + Tailwind CSS · Vite</p>
    </div>
  )
}
