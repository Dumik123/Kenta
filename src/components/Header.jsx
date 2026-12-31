import { Receipt, Settings, Target, Users } from 'lucide-react'
import { focusRing } from './ui'

export const TABS = [
  { id: 'focus', label: 'Фокус и Задачи', short: 'Фокус', icon: Target },
  { id: 'split', label: 'Сплиттер чеков', short: 'Чеки', icon: Receipt },
  { id: 'settings', label: 'Настройки', short: 'Настройки', icon: Settings },
]

export default function Header({ tab, onTabChange }) {
  const activeIndex = Math.max(
    0,
    TABS.findIndex((t) => t.id === tab),
  )

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/80 backdrop-blur-xl transition-colors duration-300">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        {/* Логотип */}
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-fg shadow-[0_0_24px_-4px_var(--glow)]">
            <Users className="h-5 w-5" strokeWidth={2.5} />
          </span>
          <span className="text-2xl font-extrabold tracking-tight">
            Squad<span className="text-accent-text">Hub</span>
          </span>
        </div>

        {/* Вкладки с плавающим индикатором */}
        <nav
          role="tablist"
          aria-label="Разделы приложения"
          className="relative grid w-full grid-cols-3 rounded-2xl border border-line bg-surface/80 p-1 lg:w-fit"
        >
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-xl bg-accent-soft ring-1 ring-accent/40 transition-transform duration-300 ease-out"
            style={{ transform: `translateX(${activeIndex * 100}%)` }}
          />
          {TABS.map(({ id, label, short, icon: Icon }) => {
            const active = id === tab
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onTabChange(id)}
                className={`relative z-10 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-2 text-sm font-semibold transition-colors duration-200 lg:w-52 ${focusRing} ${
                  active ? 'text-fg' : 'text-muted hover:text-fg'
                }`}
              >
                <Icon className={`hidden h-4 w-4 shrink-0 min-[400px]:block ${active ? 'text-accent-text' : ''}`} />
                <span className="truncate sm:hidden">{short}</span>
                <span className="hidden truncate sm:inline">{label}</span>
              </button>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
