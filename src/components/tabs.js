import { Receipt, Settings, Target } from 'lucide-react'

/** Вкладки приложения: по ним Header строит шапку, а App проверяет сохранённую вкладку */
export const TABS = [
  { id: 'focus', label: 'Фокус и Задачи', short: 'Фокус', icon: Target },
  { id: 'split', label: 'Сплиттер чеков', short: 'Чеки', icon: Receipt },
  { id: 'settings', label: 'Настройки', short: 'Настройки', icon: Settings },
]
