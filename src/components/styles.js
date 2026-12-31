/**
 * Общие строки классов — те же Tailwind-утилиты, что и в компонентах.
 * Держим их отдельно от ui.jsx, чтобы файл с компонентами экспортировал только компоненты
 * (иначе Vite не может сделать быстрый hot-reload и перезагружает страницу целиком).
 */

/** Кольцо фокуса для интерактивных элементов — видно только при навигации с клавиатуры */
export const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70'

export const inputClass = [
  'h-12 w-full rounded-xl border border-line bg-surface-2 px-4 text-base text-fg',
  'placeholder:text-muted/70 transition-[border-color,box-shadow] duration-200',
  'focus:border-accent focus:ring-4 focus:ring-accent/15',
  focusRing,
].join(' ')
