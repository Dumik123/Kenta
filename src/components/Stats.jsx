import { Flame, TrendingUp } from 'lucide-react'
import { formatMinutes, localDateKey, pluralRu } from '../utils/helpers'
import { dayStats, lastDays, streak, totals } from '../utils/stats'
import { Card, CardHeader } from './ui'

const DAY = ['день', 'дня', 'дней']
const SESSION = ['сессия', 'сессии', 'сессий']

const weekday = (date) =>
  date.toLocaleDateString('ru-RU', { weekday: 'short' }).replace(/^./, (char) => char.toUpperCase())

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-2xl border border-line bg-surface-2/60 p-3">
      <p className="text-xs font-semibold text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight">{value}</p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  )
}

/** Статистика фокус-сессий: серия дней, суммы и столбики за последние 7 дней */
export default function Stats({ stats }) {
  const todayKey = localDateKey()
  const days = lastDays(stats, todayKey)
  const streakDays = streak(stats, todayKey)
  const total = totals(stats)
  const todaySessions = dayStats(stats, todayKey).sessions
  const weekMinutes = days.reduce((sum, day) => sum + day.minutes, 0)
  const max = Math.max(1, ...days.map((day) => day.minutes))

  return (
    <Card>
      <CardHeader
        icon={TrendingUp}
        title="Статистика"
        subtitle="Фокус-сессии по дням"
        aside={
          streakDays > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-accent-text">
              <Flame className="h-4 w-4" />
              {streakDays} {pluralRu(streakDays, DAY)}
            </span>
          ) : undefined
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Сегодня" value={todaySessions} hint={pluralRu(todaySessions, SESSION)} />
        <Stat label="За неделю" value={formatMinutes(weekMinutes)} />
        <Stat label="Всего" value={formatMinutes(total.minutes)} hint={pluralRu(total.sessions, SESSION)} />
      </div>

      {/* Высота столбика — доля от лучшего дня недели; пустой день — тонкая черта */}
      <div className="mt-5">
        <div className="flex h-28 items-end gap-2">
          {days.map((day) => {
            const ratio = day.minutes / max
            return (
              <div
                key={day.key}
                className="relative flex h-full flex-1 items-end"
                title={`${day.key}: ${day.sessions} ${pluralRu(day.sessions, SESSION)}, ${day.minutes} мин`}
              >
                {day.minutes > 0 && (
                  <span
                    className="absolute left-1/2 -translate-x-1/2 text-[11px] tabular-nums text-muted"
                    style={{ bottom: `calc(${Math.max(ratio, 0.08) * 100}% + 2px)` }}
                  >
                    {day.minutes}
                  </span>
                )}
                <div
                  className={`w-full rounded-md transition-[height] duration-500 ease-out ${
                    day.minutes === 0 ? 'bg-line' : day.isToday ? 'bg-accent' : 'bg-accent/40'
                  }`}
                  style={{ height: day.minutes === 0 ? '2px' : `max(4px, ${ratio * 100}%)` }}
                />
              </div>
            )
          })}
        </div>
        <div className="mt-2 flex gap-2">
          {days.map((day) => (
            <span
              key={day.key}
              className={`flex-1 text-center text-xs ${day.isToday ? 'font-bold text-fg' : 'text-muted'}`}
            >
              {weekday(day.date)}
            </span>
          ))}
        </div>
      </div>
    </Card>
  )
}
