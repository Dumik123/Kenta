import { AlarmClock, Check, Database, Moon, Palette, Sparkles, Sun } from 'lucide-react'
import { clearBlobs } from '../utils/blobStore'
import { clearAllData, readStorage, STORAGE_KEYS } from '../utils/storage'
import { Card, CardHeader, ConfirmButton, NumberStepper } from './ui'

const THEMES = [
  {
    id: 'dark',
    name: 'Дарк',
    description: 'Графит и неоново-зелёный',
    icon: Moon,
    colors: { bg: '#0a0b0d', surface: '#1b1e25', accent: '#3ef08a', fg: '#eceef1' },
  },
  {
    id: 'neon',
    name: 'Неон',
    description: 'Глубокий чёрный и неоново-фиолетовый',
    icon: Sparkles,
    colors: { bg: '#06060a', surface: '#171723', accent: '#b98cff', fg: '#efecff' },
  },
  {
    id: 'light',
    name: 'Светлая',
    description: 'Светло-серый и изумрудный',
    icon: Sun,
    colors: { bg: '#f3f4f6', surface: '#ffffff', accent: '#059669', fg: '#121417' },
  },
]

const TIMER_PRESETS = [
  { label: 'Классика', focus: 25, break: 5 },
  { label: 'Глубокий', focus: 50, break: 10 },
  { label: 'Короткий', focus: 15, break: 3 },
  { label: 'Марафон', focus: 90, break: 20 },
]

const countStored = (key) => {
  const value = readStorage(key, [])
  return Array.isArray(value) ? value.length : 0
}

export default function Settings({ theme, onThemeChange, durations, onDurationsChange }) {
  const summary = [
    { label: 'задач', value: countStored(STORAGE_KEYS.tasks) },
    { label: 'участников', value: countStored(STORAGE_KEYS.members) },
    { label: 'чеков', value: countStored(STORAGE_KEYS.expenses) },
    { label: 'треков', value: countStored(STORAGE_KEYS.tracks) },
  ]

  const eraseEverything = () => {
    clearAllData()
    clearBlobs().catch(() => {})
    window.location.reload()
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader icon={Palette} title="Цветовая тема" subtitle="Применяется сразу и запоминается" />
        <div className="grid gap-4 sm:grid-cols-3">
          {THEMES.map(({ id, name, description, icon: Icon, colors }) => {
            const active = theme === id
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
                {/* Мини-превью темы */}
                <div
                  aria-hidden
                  className="mb-4 overflow-hidden rounded-xl border"
                  style={{ backgroundColor: colors.bg, borderColor: colors.surface }}
                >
                  <div className="h-3" style={{ backgroundColor: colors.surface }} />
                  <div className="space-y-1.5 p-2.5">
                    <div className="h-2 w-3/4 rounded-full" style={{ backgroundColor: colors.fg, opacity: 0.9 }} />
                    <div className="h-2 w-1/2 rounded-full" style={{ backgroundColor: colors.fg, opacity: 0.4 }} />
                    <div className="mt-2 h-5 w-16 rounded-md" style={{ backgroundColor: colors.accent }} />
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
        <CardHeader icon={AlarmClock} title="Таймер" subtitle="Сколько минут фокуса и отдыха нужно именно вам" />
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { key: 'focus', title: 'Фокус', hint: 'от 1 до 180 минут', min: 1, max: 180 },
            { key: 'break', title: 'Перерыв', hint: 'от 1 до 60 минут', min: 1, max: 60 },
          ].map(({ key, title, hint, min, max }) => (
            <div key={key} className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface-2/60 p-4">
              <div>
                <p className="font-bold">{title}</p>
                <p className="text-xs text-muted">{hint}</p>
              </div>
              <NumberStepper
                value={durations[key]}
                min={min}
                max={max}
                step={key === 'focus' ? 5 : 1}
                onChange={(value) => onDurationsChange({ ...durations, [key]: value })}
                label={`Минут на ${key === 'focus' ? 'фокус' : 'перерыв'}`}
              />
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm font-semibold text-muted">Готовые варианты</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {TIMER_PRESETS.map(({ label, focus, break: rest }) => {
            const active = durations.focus === focus && durations.break === rest
            return (
              <button
                key={label}
                type="button"
                aria-pressed={active}
                onClick={() => onDurationsChange({ focus, break: rest })}
                className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                  active ? 'border-accent/60 bg-accent-soft text-fg' : 'border-line bg-surface-2 text-muted hover:border-muted hover:text-fg'
                }`}
              >
                {label} · {focus}/{rest}
              </button>
            )
          })}
        </div>
      </Card>

      <Card>
        <CardHeader
          icon={Database}
          title="Данные"
          subtitle="Всё хранится локально в браузере (localStorage и IndexedDB) и никуда не отправляется"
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
