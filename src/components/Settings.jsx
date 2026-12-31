import { useRef, useState } from 'react'
import {
  AlarmClock,
  Bell,
  Check,
  Database,
  Download,
  Flower2,
  Moon,
  Palette,
  Pencil,
  Pipette,
  Plus,
  Sparkles,
  Sun,
  Sunset,
  Upload,
  Waves,
} from 'lucide-react'
import { buildBackup, describeBackup, parseBackup } from '../utils/backup'
import { downloadFile, localDateKey, pluralRu } from '../utils/helpers'
import { notificationPermission, requestNotifications } from '../utils/notifications'
import {
  FOCUS_OPTIONS,
  LONG_BREAK_OPTIONS,
  LONG_EVERY_OPTIONS,
  POMODORO_PRESETS,
  SHORT_BREAK_OPTIONS,
} from '../utils/pomodoro'
import { clearBlobs } from '../utils/blobStore'
import { clearAllData, readAllStorage, readStorage, STORAGE_KEYS, writeAllStorage } from '../utils/storage'
import { ACCENTS, BASE_COLOR_KEYS, MAX_CUSTOM_THEMES } from '../utils/themes'
import ColorPicker from './ColorPicker'
import ThemeEditor from './ThemeEditor'
import ThemePreview from './ThemePreview'
import { focusRing } from './styles'
import { Button, Card, CardHeader, ConfirmButton, Field, Select } from './ui'

const THEME_ICONS = { dark: Moon, neon: Sparkles, ocean: Waves, sunset: Sunset, light: Sun, sakura: Flower2 }

const MINUTE = ['минута', 'минуты', 'минут']
const SESSION_OF = ['сессии', 'сессий', 'сессий'] // «длинный перерыв после 4 сессий»
const NOTIFICATION_HINTS = {
  unsupported: 'Этот браузер не умеет показывать уведомления',
  denied: 'Уведомления запрещены в настройках браузера',
  default: 'При включении браузер спросит разрешение — один раз',
  granted: 'Придут, если вкладка свёрнута',
}

const RAINBOW = 'bg-[conic-gradient(#f87171,#facc15,#4ade80,#38bdf8,#a78bfa,#f472b6,#f87171)]'
const SWATCH_RING = 'ring-2 ring-fg ring-offset-2 ring-offset-surface'
const OVERLAY_BUTTON = 'cursor-pointer rounded-lg text-muted transition-colors hover:bg-line/60 hover:text-fg'

const countStored = (key) => {
  const value = readStorage(key, [])
  return Array.isArray(value) ? value.length : 0
}

/** Четыре цвета, которые правит редактор, из полного набора темы */
const pickBaseColors = (colors) => Object.fromEntries(BASE_COLOR_KEYS.map((key) => [key, colors[key]]))

/** Кружок цвета в палитре акцента */
function Swatch({ name, color, rainbow = false, icon: Icon, selected, onSelect, ...props }) {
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
      {...props}
    >
      <span
        className={`flex h-10 w-10 items-center justify-center rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.15)] transition-transform duration-200 group-hover:scale-110 ${
          selected ? SWATCH_RING : ''
        } ${rainbow ? RAINBOW : ''}`}
        style={rainbow ? undefined : { backgroundColor: color }}
      >
        {Icon && <Icon className="h-4 w-4 text-white drop-shadow-[0_1px_2px_rgb(0_0_0/0.7)]" />}
      </span>
      <span className="w-full truncate text-center text-xs font-semibold text-muted">{name}</span>
    </button>
  )
}

/** Переключатель «вкл/выкл» */
function Switch({ on, label, disabled = false, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={`relative h-7 w-12 shrink-0 cursor-pointer rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing} ${
        on ? 'bg-accent' : 'bg-line'
      }`}
    >
      <span
        className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all duration-200 ${on ? 'left-6' : 'left-1'}`}
      />
    </button>
  )
}

export default function Settings({
  theme,
  themes,
  accent,
  draft,
  onThemeChange,
  onAccentChange,
  onDraftChange,
  onSaveTheme,
  onDeleteTheme,
  pomodoro,
  onPomodoroChange,
  notify,
  onNotifyChange,
}) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const [permission, setPermission] = useState(notificationPermission)
  const fileInput = useRef(null)
  // Выбранный для восстановления файл: { name, summary, data } — ждёт подтверждения, или { name, error }
  const [restore, setRestore] = useState(null)

  const notificationsOn = notify && permission === 'granted'

  // Разрешение браузер даёт только по действию пользователя — поэтому спрашиваем здесь, в клике
  const toggleNotifications = async () => {
    if (notificationsOn) {
      onNotifyChange(false)
      return
    }
    const result = await requestNotifications()
    setPermission(result)
    onNotifyChange(result === 'granted')
  }

  const summary = [
    { label: 'задач', value: countStored(STORAGE_KEYS.tasks) },
    { label: 'треков', value: countStored(STORAGE_KEYS.tracks) },
    { label: 'участников', value: countStored(STORAGE_KEYS.members) },
    { label: 'чеков', value: countStored(STORAGE_KEYS.expenses) },
  ]

  const eraseEverything = () => {
    clearAllData()
    // Аудио своих треков лежит в IndexedDB — его тоже убираем
    clearBlobs().catch(() => {})
    window.location.reload()
  }

  const downloadBackup = () => {
    downloadFile(`squadhub-backup-${localDateKey()}.json`, JSON.stringify(buildBackup(readAllStorage()), null, 2))
  }

  const pickBackup = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = '' // чтобы тот же файл можно было выбрать ещё раз
    if (!file) return
    let text
    try {
      text = await file.text()
    } catch {
      setRestore({ name: file.name, error: 'Не удалось прочитать файл' })
      return
    }
    const parsed = parseBackup(text)
    setRestore(
      parsed.ok
        ? { name: file.name, summary: describeBackup(parsed.counts), data: parsed.data }
        : { name: file.name, error: parsed.error },
    )
  }

  // Копия заменяет всё: чего в ней нет — того и не должно остаться от старых данных
  const applyBackup = () => {
    clearAllData()
    clearBlobs().catch(() => {})
    writeAllStorage(restore.data)
    window.location.reload()
  }

  const nativeAccent = theme.colors.accent
  // Выбран цвет, которого нет в палитре, — значит его взяли пикером
  const customSelected = Boolean(accent) && !ACCENTS.some((item) => item.hex === accent)
  const customCount = themes.filter((item) => item.custom).length

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader
          icon={draft ? Pencil : Palette}
          title={draft ? (draft.id ? 'Своя тема' : 'Новая тема') : 'Цветовая тема'}
          subtitle={
            draft
              ? 'Правки сразу видны на всей странице'
              : 'Встроенные и ваши собственные — применяется сразу и запоминается'
          }
        />

        {draft ? (
          <ThemeEditor
            key={draft.id ?? 'new'}
            draft={draft}
            onChange={onDraftChange}
            onCancel={() => onDraftChange(null)}
            onSave={onSaveTheme}
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              {themes.map((item) => {
                const active = theme.id === item.id
                const Icon = THEME_ICONS[item.id] ?? Palette
                return (
                  <div key={item.id} className="relative">
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => onThemeChange(item.id)}
                      className={`w-full cursor-pointer rounded-2xl border-2 p-4 text-left transition-all duration-300 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 ${
                        active ? 'border-accent shadow-[0_0_30px_-8px_var(--glow)]' : 'border-line hover:border-muted'
                      }`}
                    >
                      <ThemePreview theme={item} accent={accent} className="mb-4" />
                      <div className="flex items-center gap-2">
                        <Icon className="h-5 w-5 shrink-0 text-muted" />
                        <span className="truncate text-lg font-bold">{item.name}</span>
                        {active && <Check className="ml-auto h-5 w-5 shrink-0 text-accent-text" strokeWidth={2.5} />}
                      </div>
                      {item.description && <p className="mt-1 text-sm text-muted">{item.description}</p>}
                    </button>

                    {/* У своей темы поверх превью — правка и удаление */}
                    {item.custom && (
                      <div className="absolute right-2 top-2 z-10 flex gap-1 rounded-xl bg-surface/85 p-1 backdrop-blur">
                        <button
                          type="button"
                          title="Изменить тему"
                          aria-label={`Изменить тему ${item.name}`}
                          onClick={() =>
                            onDraftChange({ id: item.id, name: item.name, colors: pickBaseColors(item.colors) })
                          }
                          className={`h-8 w-8 ${focusRing} ${OVERLAY_BUTTON}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <ConfirmButton
                          onConfirm={() => onDeleteTheme(item.id)}
                          title={`Удалить тему ${item.name}`}
                          className={OVERLAY_BUTTON}
                        />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="mt-5 flex justify-center">
              <Button
                variant="ghost"
                onClick={() => onDraftChange({ id: null, name: '', colors: pickBaseColors(theme.colors) })}
                disabled={customCount >= MAX_CUSTOM_THEMES}
              >
                <Plus className="h-4 w-4" /> Создать свою тему
              </Button>
            </div>
          </>
        )}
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
          <Swatch
            name="Свой"
            color={accent}
            rainbow={!customSelected}
            icon={customSelected ? undefined : Pipette}
            selected={customSelected || pickerOpen}
            onSelect={() => setPickerOpen((open) => !open)}
            aria-expanded={pickerOpen}
          />
        </div>
        {pickerOpen && <ColorPicker className="mt-4" value={accent ?? nativeAccent} onChange={onAccentChange} />}
      </Card>

      <Card>
        <CardHeader icon={AlarmClock} title="Помодоро" subtitle="Длительности и длинный перерыв" />
        <div className="mb-4 flex flex-wrap gap-2">
          {POMODORO_PRESETS.map((preset) => {
            const active = pomodoro.focus === preset.focus && pomodoro.shortBreak === preset.shortBreak
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => onPomodoroChange({ ...pomodoro, focus: preset.focus, shortBreak: preset.shortBreak })}
                className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${focusRing} ${
                  active
                    ? 'border-accent/60 bg-accent-soft text-fg'
                    : 'border-line bg-surface-2 text-muted hover:border-muted hover:text-fg'
                }`}
              >
                {preset.label} · {preset.focus}/{preset.shortBreak}
              </button>
            )
          })}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Фокус" htmlFor="pomodoro-focus">
            <Select
              id="pomodoro-focus"
              value={pomodoro.focus}
              onChange={(event) => onPomodoroChange({ ...pomodoro, focus: Number(event.target.value) })}
            >
              {FOCUS_OPTIONS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} {pluralRu(minutes, MINUTE)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Перерыв" htmlFor="pomodoro-break">
            <Select
              id="pomodoro-break"
              value={pomodoro.shortBreak}
              onChange={(event) => onPomodoroChange({ ...pomodoro, shortBreak: Number(event.target.value) })}
            >
              {SHORT_BREAK_OPTIONS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} {pluralRu(minutes, MINUTE)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Длинный перерыв" htmlFor="pomodoro-long">
            <Select
              id="pomodoro-long"
              value={pomodoro.longBreak}
              onChange={(event) => onPomodoroChange({ ...pomodoro, longBreak: Number(event.target.value) })}
            >
              {LONG_BREAK_OPTIONS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} {pluralRu(minutes, MINUTE)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Длинный перерыв — после" htmlFor="pomodoro-every">
            <Select
              id="pomodoro-every"
              value={pomodoro.longEvery}
              onChange={(event) => onPomodoroChange({ ...pomodoro, longEvery: Number(event.target.value) })}
            >
              {LONG_EVERY_OPTIONS.map((count) => (
                <option key={count} value={count}>
                  {count} {pluralRu(count, SESSION_OF)}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="mt-5 flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface-2/60 p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
              <Bell className="h-5 w-5" strokeWidth={2.2} />
            </span>
            <div>
              <p className="font-semibold">Уведомления в конце сессии</p>
              <p className="text-sm text-muted">{NOTIFICATION_HINTS[permission]}</p>
            </div>
          </div>
          <Switch
            on={notificationsOn}
            label="Уведомления в конце сессии"
            disabled={permission === 'unsupported'}
            onToggle={toggleNotifications}
          />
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

        {/* Резервная копия: скачать всё одним файлом и восстановить из него */}
        <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-line bg-surface-2/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">
            <b className="block text-base text-fg">Резервная копия</b>
            Темы, задачи, статистика и расчёты одним файлом — чтобы перенести в другой браузер
          </p>
          <div className="flex shrink-0 gap-2">
            <Button variant="ghost" onClick={downloadBackup}>
              <Download className="h-4 w-4" /> Скачать
            </Button>
            <Button variant="ghost" onClick={() => fileInput.current.click()}>
              <Upload className="h-4 w-4" /> Восстановить
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              aria-label="Файл резервной копии"
              className="hidden"
              onChange={pickBackup}
            />
          </div>
        </div>
        {restore?.error && (
          <p role="alert" className="mt-3 text-sm font-medium text-danger">
            «{restore.name}»: {restore.error}
          </p>
        )}
        {restore && !restore.error && (
          <div
            role="alertdialog"
            aria-labelledby="restore-title"
            className="mt-4 flex animate-fade-up flex-col gap-3 rounded-2xl border border-accent/30 bg-accent-soft/60 p-4 sm:flex-row sm:items-center"
          >
            <div className="min-w-0 flex-1">
              <p id="restore-title" className="break-words font-semibold">
                Восстановить из файла «{restore.name}»?
              </p>
              <p className="text-sm text-muted">
                {restore.summary} — текущие данные заменятся, страница перезагрузится
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <ConfirmButton onConfirm={applyBackup} title="Заменить данные из копии" confirmText="Точно заменить?">
                Заменить
              </ConfirmButton>
              <Button variant="ghost" size="sm" onClick={() => setRestore(null)}>
                Отмена
              </Button>
            </div>
          </div>
        )}
      </Card>

      <p className="text-center text-sm text-muted">SquadHub · React + Tailwind CSS · Vite</p>
    </div>
  )
}
