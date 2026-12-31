import { useState } from 'react'
import { Check, ListChecks, Plus, Trash2 } from 'lucide-react'
import { usePersistentState } from '../hooks/usePersistentState'
import { uid } from '../utils/helpers'
import { STORAGE_KEYS } from '../utils/storage'
import { focusRing, inputClass } from './styles'
import { Button, Card, CardHeader, ConfirmButton, EmptyState } from './ui'

const FILTERS = [
  { id: 'all', label: 'Все' },
  { id: 'active', label: 'Активные' },
  { id: 'done', label: 'Готовые' },
]

function sanitizeTasks(list) {
  if (!Array.isArray(list)) return []
  return list
    .filter((task) => task && typeof task.id === 'string' && typeof task.text === 'string')
    .map((task) => ({
      id: task.id,
      text: task.text,
      done: Boolean(task.done),
      createdAt: Number(task.createdAt) || 0,
    }))
}

export default function Tasks({ className = '' }) {
  const [tasks, setTasks] = usePersistentState(STORAGE_KEYS.tasks, [], sanitizeTasks)
  const [text, setText] = useState('')
  const [filter, setFilter] = useState('all')

  const doneCount = tasks.filter((task) => task.done).length
  const progress = tasks.length ? doneCount / tasks.length : 0

  const visible = tasks
    .filter((task) => (filter === 'active' ? !task.done : filter === 'done' ? task.done : true))
    // Выполненные опускаются вниз, чтобы активные всегда были на виду
    .sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt - b.createdAt)

  const addTask = (event) => {
    event.preventDefault()
    const value = text.trim()
    if (!value) return
    setTasks((list) => [...list, { id: uid(), text: value, done: false, createdAt: Date.now() }])
    setText('')
  }

  const toggleTask = (id) =>
    setTasks((list) => list.map((task) => (task.id === id ? { ...task, done: !task.done } : task)))

  const removeTask = (id) => setTasks((list) => list.filter((task) => task.id !== id))

  const clearDone = () => setTasks((list) => list.filter((task) => !task.done))

  return (
    <Card className={className}>
      <CardHeader
        icon={ListChecks}
        title="Задачи"
        subtitle={tasks.length ? `Выполнено ${doneCount} из ${tasks.length}` : 'Сначала главное — остальное потом'}
        aside={
          doneCount > 0 ? (
            <Button size="sm" variant="ghost" onClick={clearDone}>
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">Очистить</span>
            </Button>
          ) : null
        }
      />

      <form onSubmit={addTask} className="flex gap-2">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Что нужно сделать?"
          maxLength={200}
          aria-label="Новая задача"
          className={inputClass}
        />
        <Button type="submit" className="w-12 shrink-0 px-0 sm:w-auto sm:px-5" aria-label="Добавить задачу">
          <Plus className="h-5 w-5" />
          <span className="hidden sm:inline">Добавить</span>
        </Button>
      </form>

      {/* Прогресс */}
      {tasks.length > 0 && (
        <div className="mt-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Фильтры */}
      {tasks.length > 0 && (
        <div className="mt-4 inline-flex rounded-full border border-line bg-surface-2 p-1">
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              aria-pressed={filter === id}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-semibold transition-all duration-200 ${focusRing} ${
                filter === id ? 'bg-accent-soft text-fg' : 'text-muted hover:text-fg'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Список */}
      <div className="mt-4">
        {tasks.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            title="Пока нет задач"
            hint="Добавьте первую — и запустите таймер, чтобы начать фокус-сессию"
          />
        ) : visible.length === 0 ? (
          <EmptyState icon={Check} title="Здесь пусто" hint="В этом фильтре пока нет задач" />
        ) : (
          <ul className="space-y-2">
            {visible.map((task) => (
              <li
                key={task.id}
                className="group flex animate-fade-up items-center gap-3 rounded-2xl border border-line bg-surface-2/60 p-3 transition-colors hover:border-muted"
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={task.done}
                  aria-label={task.done ? 'Отметить как невыполненную' : 'Отметить выполненной'}
                  onClick={() => toggleTask(task.id)}
                  className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 transition-all duration-200 active:scale-90 ${focusRing} ${
                    task.done ? 'border-accent bg-accent text-accent-fg' : 'border-muted hover:border-accent'
                  }`}
                >
                  {task.done && <Check className="h-4 w-4 animate-pop" strokeWidth={3} />}
                </button>
                <span
                  className={`min-w-0 flex-1 break-words text-lg transition-colors duration-300 ${
                    task.done ? 'text-muted line-through' : 'text-fg'
                  }`}
                >
                  {task.text}
                </span>
                <ConfirmButton
                  onConfirm={() => removeTask(task.id)}
                  className="max-sm:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
}
