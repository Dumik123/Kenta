import { useEffect, useState } from 'react'
import { decodeSplit } from '../utils/splitShare'
import { readStorage, STORAGE_KEYS } from '../utils/storage'

/**
 * Расчёт, пришедший по ссылке вида .../#split=...
 * Хеш читаем один раз за загрузку страницы: при расшифровке генерируются новые id,
 * и участники с чеками должны получить id из одной и той же расшифровки.
 */
let cached // undefined — ещё не читали, null — ссылки нет (или её уже применили/отклонили)

export function getSharedSplit() {
  if (cached === undefined) cached = decodeSplit(typeof window === 'undefined' ? '' : window.location.hash)
  return cached
}

/** Убрать ссылку из адресной строки и забыть её: расчёт либо применили, либо отклонили */
export function dismissSharedSplit() {
  cached = null
  if (typeof window !== 'undefined' && window.location.hash) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
  }
}

/**
 * Ссылку могут открыть и в уже открытой вкладке приложения — тогда меняется только хеш,
 * и страница не перезагружается сама. Перезагружаем вручную, иначе ссылку никто не прочитает.
 */
export function useSharedSplitNavigation() {
  useEffect(() => {
    const reloadOnSharedLink = (event) => {
      if (event.newURL.includes('#split=')) window.location.reload()
    }
    window.addEventListener('hashchange', reloadOnSharedLink)
    return () => window.removeEventListener('hashchange', reloadOnSharedLink)
  }, [])
}

/** У пользователя уже есть свой расчёт? Тогда присланный по ссылке не применяем молча, а спрашиваем */
export function hasOwnSplit() {
  return [STORAGE_KEYS.members, STORAGE_KEYS.expenses].some((key) => {
    const list = readStorage(key, [])
    return Array.isArray(list) && list.length > 0
  })
}

/**
 * Значение участников или чеков при загрузке.
 * Если своих данных нет вообще — сразу подставляем расчёт из ссылки:
 * человек открыл её, чтобы увидеть расчёт, а не вопрос.
 */
export function withSharedSplit(own, part) {
  if (own.length > 0 || hasOwnSplit()) return own
  return getSharedSplit()?.[part] ?? own
}

/** Расчёт по ссылке и вопрос «заменить им ваш?», если свои данные уже были */
export function useSharedSplit() {
  const [state, setState] = useState(() => {
    const shared = getSharedSplit()
    return { shared, prompted: Boolean(shared) && hasOwnSplit() }
  })

  // Ссылку без вопроса сразу убираем из адресной строки — иначе она вернётся при обновлении страницы
  useEffect(() => {
    if (state.shared && !state.prompted) dismissSharedSplit()
  }, [state])

  const close = () => setState((current) => ({ ...current, prompted: false }))

  return { ...state, close }
}
