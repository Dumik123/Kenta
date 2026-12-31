import { useEffect, useState } from 'react'
import { ChevronDown, Music2, Trash2 } from 'lucide-react'
import { avatarColor, clamp, getInitials } from '../utils/helpers'

export const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70'

export const inputClass = [
  'h-12 w-full rounded-xl border border-line bg-surface-2 px-4 text-base text-fg',
  'placeholder:text-muted/70 transition-[border-color,box-shadow] duration-200',
  'focus:border-accent focus:ring-4 focus:ring-accent/15',
  focusRing,
].join(' ')

export function Card({ className = '', children, ...props }) {
  return (
    <section
      className={`rounded-3xl border border-line bg-surface/90 p-5 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.8)] backdrop-blur-sm transition-colors duration-300 sm:p-6 ${className}`}
      {...props}
    >
      {children}
    </section>
  )
}

export function CardHeader({ icon: Icon, title, subtitle, aside }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-4">
      <div className="flex items-center gap-3">
        {Icon && (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
            <Icon className="h-5 w-5" strokeWidth={2.2} />
          </span>
        )}
        <div>
          <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
      </div>
      {aside}
    </div>
  )
}

const AVATAR_SIZES = {
  sm: 'h-6 w-6 text-[10px]',
  md: 'h-9 w-9 text-sm',
  lg: 'h-12 w-12 text-base',
}

export function Avatar({ name, seed, size = 'md', className = '' }) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold text-[#0b0d10] ${AVATAR_SIZES[size]} ${className}`}
      style={{ backgroundColor: avatarColor(seed ?? name) }}
    >
      {getInitials(name)}
    </span>
  )
}

const BUTTON_VARIANTS = {
  primary: 'bg-accent text-accent-fg shadow-[0_0_28px_-6px_var(--glow)] hover:brightness-110',
  ghost: 'border border-line bg-surface-2 text-fg hover:border-muted hover:bg-line/50',
  danger: 'bg-danger/10 text-danger hover:bg-danger/20',
}

const BUTTON_SIZES = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-5 text-base',
  lg: 'h-13 px-5 text-lg sm:px-7',
  icon: 'h-10 w-10 p-0',
  iconSm: 'h-9 w-9 p-0',
}

export function Button({ variant = 'primary', size = 'md', shape = 'square', className = '', type = 'button', ...props }) {
  return (
    <button
      type={type}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 font-semibold transition-all duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 ${focusRing} ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${
        shape === 'round' ? 'rounded-full' : 'rounded-xl'
      } ${className}`}
      {...props}
    />
  )
}

/** Счётчик с кнопками «−» / «+» и полем ввода */
export function NumberStepper({ value, min = 1, max = 60, step = 1, onChange, label }) {
  const [text, setText] = useState(String(value))

  useEffect(() => {
    setText(String(value))
  }, [value])

  const commit = (raw) => {
    const parsed = Number(raw)
    if (raw.trim() !== '' && Number.isFinite(parsed)) onChange(clamp(Math.round(parsed), min, max))
    else setText(String(value))
  }

  const stepButton =
    'flex h-full w-11 cursor-pointer items-center justify-center text-2xl font-semibold text-muted transition-colors hover:bg-line/40 hover:text-fg disabled:cursor-not-allowed disabled:opacity-30'

  return (
    <div className="inline-flex h-12 items-center overflow-hidden rounded-xl border border-line bg-surface-2 transition focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15">
      <button
        type="button"
        aria-label={`Уменьшить: ${label}`}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - step))}
        className={stepButton}
      >
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={text}
        aria-label={label}
        onChange={(event) => setText(event.target.value)}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit(event.currentTarget.value)
        }}
        className="h-full w-14 appearance-none bg-transparent text-center text-lg font-bold tabular-nums text-fg outline-none"
      />
      <button
        type="button"
        aria-label={`Увеличить: ${label}`}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + step))}
        className={stepButton}
      >
        +
      </button>
    </div>
  )
}

/** Обложка трека: картинка или заглушка с нотой */
export function Cover({ src, alt = '', className = '' }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-surface-2 to-line ${className}`}
    >
      {src ? (
        <img src={src} alt={alt} draggable={false} className="h-full w-full object-cover" />
      ) : (
        <Music2 className="h-1/2 w-1/2 text-muted" strokeWidth={1.8} />
      )}
    </span>
  )
}

export function Field({ label, htmlFor, hint, error, children }) {
  const Tag = htmlFor ? 'label' : 'span'
  return (
    <div>
      <Tag htmlFor={htmlFor} className="mb-2 block text-sm font-semibold text-muted">
        {label}
      </Tag>
      {children}
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-danger">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  )
}

export function Select({ className = '', children, ...props }) {
  return (
    <div className="relative">
      <select className={`${inputClass} cursor-pointer appearance-none pr-10 ${className}`} {...props}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
    </div>
  )
}

/**
 * Кнопка удаления с подтверждением: первый клик переводит в режим «Удалить?»,
 * второй — удаляет. Через 2,5 секунды сбрасывается. Защищает от случайного клика.
 */
export function ConfirmButton({
  onConfirm,
  title = 'Удалить',
  confirmText = 'Удалить?',
  variant = 'icon',
  className = '',
  children,
  ...props
}) {
  const [armed, setArmed] = useState(false)

  useEffect(() => {
    if (!armed) return undefined
    const timer = setTimeout(() => setArmed(false), 2500)
    return () => clearTimeout(timer)
  }, [armed])

  const idleClasses =
    variant === 'danger'
      ? 'h-10 border border-danger/40 bg-danger/10 px-4 text-danger hover:bg-danger/20'
      : 'h-8 px-2 text-muted hover:bg-danger/10 hover:text-danger'

  return (
    <button
      type="button"
      title={armed ? 'Нажмите ещё раз, чтобы удалить' : title}
      aria-label={armed ? 'Подтвердить удаление' : title}
      onClick={() => {
        if (armed) {
          setArmed(false)
          onConfirm()
        } else {
          setArmed(true)
        }
      }}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg text-sm font-semibold transition-all duration-200 active:scale-95 ${focusRing} ${
        armed ? 'h-8 bg-danger px-2.5 text-white' : idleClasses
      } ${className}`}
      {...props}
    >
      {armed ? confirmText : (children ?? <Trash2 className="h-4 w-4" />)}
    </button>
  )
}

export function EmptyState({ icon: Icon, title, hint, action }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-2 text-muted">
        <Icon className="h-7 w-7" strokeWidth={1.8} />
      </span>
      <p className="text-lg font-semibold">{title}</p>
      {hint && <p className="mt-1 max-w-xs text-sm text-muted">{hint}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
