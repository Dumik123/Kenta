import { useEffect, useRef } from 'react'
import { Pipette } from 'lucide-react'
import { fromHsv, normalizeHex, parseHex, toHex, toHsv } from '../utils/color'
import { ACCENTS } from '../utils/themes'
import { focusRing } from './styles'
import { Button } from './ui'

const clamp01 = (value) => Math.min(1, Math.max(0, value))

/** Где внутри элемента точка: доли ширины и высоты, 0–1 */
const fraction = (element, clientX, clientY) => {
  const rect = element.getBoundingClientRect()
  return { x: clamp01((clientX - rect.left) / rect.width), y: clamp01((clientY - rect.top) / rect.height) }
}

/** Общий обработчик для квадрата и полосы: ловим палец/курсор и реагируем на движение, пока зажато */
const pointerProps = (pick) => ({
  onPointerDown: (event) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    pick(event)
  },
  onPointerMove: (event) => {
    if (event.buttons === 1) pick(event)
  },
})

/** Квадрат «насыщенность/яркость»: по горизонтали насыщенность, по вертикали яркость */
function SaturationValueArea({ hsv, color, onChange }) {
  const pick = (event) => {
    const { x, y } = fraction(event.currentTarget, event.clientX, event.clientY)
    onChange({ ...hsv, s: x, v: 1 - y })
  }
  return (
    <div
      aria-hidden
      className="relative h-40 cursor-crosshair touch-none rounded-xl"
      style={{
        backgroundColor: `hsl(${hsv.h} 100% 50%)`,
        backgroundImage: 'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)',
      }}
      {...pointerProps(pick)}
    >
      <span
        className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.5)]"
        style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, backgroundColor: color }}
      />
    </div>
  )
}

/** Полоса тона: слева красный, через все цвета обратно к красному */
function HueSlider({ hue, onChange }) {
  const pick = (event) => onChange(fraction(event.currentTarget, event.clientX, event.clientY).x * 360)
  return (
    <div
      aria-hidden
      className="relative mt-3 h-3 cursor-pointer touch-none rounded-full"
      style={{ backgroundImage: 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)' }}
      {...pointerProps(pick)}
    >
      <span
        className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.4)]"
        style={{ left: `${(hue / 360) * 100}%`, backgroundColor: `hsl(${hue} 100% 50%)` }}
      />
    </div>
  )
}

/**
 * Выбор любого цвета: квадрат насыщенности/яркости, полоса тона, поле hex, заготовки
 * и пипетка с экрана (там, где браузер её умеет). Наружу уходит только валидный hex.
 */
export default function ColorPicker({ value, onChange, className = '' }) {
  const color = normalizeHex(value) ?? '#000000'
  const hsv = toHsv(parseHex(color))
  const hexInput = useRef(null)
  const supportsEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window

  // Когда цвет меняют квадратом, полосой или заготовкой — обновляем поле hex, если в нём не печатают
  useEffect(() => {
    if (hexInput.current && document.activeElement !== hexInput.current) hexInput.current.value = color
  }, [color])

  const setHsv = (next) => onChange(toHex(fromHsv(next)))

  const pickFromScreen = async () => {
    try {
      const result = await new window.EyeDropper().open()
      const picked = normalizeHex(result.sRGBHex)
      if (picked) onChange(picked)
    } catch {
      /* пользователь закрыл пипетку */
    }
  }

  return (
    <div className={`rounded-2xl border border-line bg-surface-2/50 p-3 sm:p-4 ${className}`}>
      <SaturationValueArea hsv={hsv} color={color} onChange={setHsv} />
      <HueSlider hue={hsv.h} onChange={(h) => setHsv({ ...hsv, h })} />

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          ref={hexInput}
          defaultValue={color}
          onChange={(event) => {
            const next = normalizeHex(event.target.value)
            if (next) onChange(next)
          }}
          onBlur={(event) => {
            event.target.value = color
          }}
          aria-label="Цвет в hex"
          spellCheck={false}
          className="h-9 w-28 rounded-lg border border-line bg-surface px-3 font-mono text-sm text-fg transition-colors focus:border-accent"
        />
        {ACCENTS.map(({ name, hex }) => (
          <button
            key={hex}
            type="button"
            title={name}
            aria-label={name}
            onClick={() => onChange(hex)}
            className={`h-7 w-7 cursor-pointer rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.15)] transition-transform duration-150 hover:scale-110 active:scale-95 ${focusRing} ${
              color === hex ? 'ring-2 ring-fg ring-offset-2 ring-offset-surface' : ''
            }`}
            style={{ backgroundColor: hex }}
          />
        ))}
        {supportsEyeDropper && (
          <Button size="sm" variant="ghost" onClick={pickFromScreen}>
            <Pipette className="h-4 w-4" /> С экрана
          </Button>
        )}
      </div>
    </div>
  )
}
