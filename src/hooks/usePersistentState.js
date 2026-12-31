import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { readStorage, writeStorage } from '../utils/storage'

/**
 * useState, который автоматически сохраняет значение в localStorage
 * и синхронизируется между открытыми вкладками браузера.
 *
 * @param {string} key
 * @param {*} initialValue — значение по умолчанию (и резервное при ошибке чтения)
 * @param {(value: *) => *} [normalize] — проверка и приведение загруженного значения
 */
export function usePersistentState(key, initialValue, normalize) {
  const [value, setValue] = useState(() => readStorage(key, initialValue, normalize))
  // Что уже лежит в хранилище (в виде строки): не записываем то же самое повторно,
  // иначе две вкладки, получив событие storage друг от друга, будут писать по кругу
  const lastSerialized = useRef(null)

  useEffect(() => {
    const json = JSON.stringify(value)
    if (json === lastSerialized.current) return
    lastSerialized.current = json
    writeStorage(key, value)
  }, [key, value])

  // Синхронизация с другими вкладками: useEffectEvent всегда видит актуальные key и normalize,
  // поэтому слушателя не нужно перевешивать
  const syncFromStorage = useEffectEvent((event) => {
    if (event.key !== key) return
    const next = event.newValue === null ? initialValue : readStorage(key, initialValue, normalize)
    lastSerialized.current = JSON.stringify(next)
    // Значение могло прийти в другой «обёртке», но быть тем же — тогда не перерисовываем
    setValue((current) => (JSON.stringify(current) === lastSerialized.current ? current : next))
  })

  useEffect(() => {
    window.addEventListener('storage', syncFromStorage)
    return () => window.removeEventListener('storage', syncFromStorage)
  }, [key])

  return [value, setValue]
}
