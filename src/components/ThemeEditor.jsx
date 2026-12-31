import { useState } from 'react'
import { Check } from 'lucide-react'
import { contrastRatio, parseHex } from '../utils/color'
import { MAX_THEME_NAME } from '../utils/themes'
import ColorPicker from './ColorPicker'
import ThemePreview from './ThemePreview'
import { focusRing, inputClass } from './styles'
import { Button, Field } from './ui'

const FIELDS = [
  { key: 'accent', label: 'Акцент' },
  { key: 'bg', label: 'Фон' },
  { key: 'surface', label: 'Карточки' },
  { key: 'fg', label: 'Текст' },
]

/** Ниже этого контраста текст на фоне нечитаем — сохранять тему не даём */
const MIN_TEXT_CONTRAST = 3

/**
 * Редактор своей темы. Сам ничего не хранит: черновик лежит в App и сразу применяется ко всей странице,
 * здесь только правятся его название и четыре цвета.
 */
export default function ThemeEditor({ draft, onChange, onCancel, onSave }) {
  const [active, setActive] = useState('accent')
  const textContrast = contrastRatio(parseHex(draft.colors.fg), parseHex(draft.colors.bg))
  const nameIsSet = draft.name.trim().length > 0
  const canSave = nameIsSet && textContrast >= MIN_TEXT_CONTRAST

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <ThemePreview theme={draft} size="lg" />

        <div className="space-y-3">
          <Field label="Название" htmlFor="theme-name">
            <input
              id="theme-name"
              value={draft.name}
              onChange={(event) => onChange({ ...draft, name: event.target.value.slice(0, MAX_THEME_NAME) })}
              placeholder="Например: Ночь в Токио"
              maxLength={MAX_THEME_NAME}
              className={inputClass}
            />
          </Field>

          {/* Какой цвет сейчас правим — тот и показан в пикере ниже */}
          <div className="grid grid-cols-2 gap-2">
            {FIELDS.map(({ key, label }) => {
              const selected = active === key
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setActive(key)}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2 text-left transition-colors duration-200 ${focusRing} ${
                    selected ? 'border-accent bg-accent-soft' : 'border-line bg-surface-2/50 hover:border-muted'
                  }`}
                >
                  <span
                    className="h-8 w-8 shrink-0 rounded-lg shadow-[inset_0_0_0_1px_rgb(0_0_0/0.15)]"
                    style={{ backgroundColor: draft.colors[key] }}
                  />
                  <span className="min-w-0">
                    <span className="block text-xs text-muted">{label}</span>
                    <span className="block truncate font-mono text-sm">{draft.colors[key]}</span>
                  </span>
                </button>
              )
            })}
          </div>

          {textContrast < 4.5 && (
            <p role="status" className="text-xs font-medium text-danger">
              {textContrast < MIN_TEXT_CONTRAST
                ? 'Текст почти не виден на фоне — выберите более контрастные цвета'
                : 'Текст слабо виден на фоне — стоит сделать контраст сильнее'}
            </p>
          )}
        </div>
      </div>

      {/* key пересоздаёт пикер при смене поля — так поле hex сбрасывается в цвет нового поля */}
      <ColorPicker
        key={active}
        value={draft.colors[active]}
        onChange={(hex) => onChange({ ...draft, colors: { ...draft.colors, [active]: hex } })}
      />

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => onSave(draft)} disabled={!canSave}>
          <Check className="h-5 w-5" /> Сохранить тему
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Отмена
        </Button>
      </div>
    </div>
  )
}
