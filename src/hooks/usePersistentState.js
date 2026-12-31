import { useEffect, useEffectEvent, useState } from 'react'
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

  useEffect(() => {
    writeStorage(key, value)
  }, [key, value])

  // Синхронизация с другими вкладками: useEffectEvent всегда видит актуальные key и normalize,
  // поэтому слушателя не нужно перевешивать
  const syncFromStorage = useEffectEvent((event) => {
    if (event.key !== key) return
    setValue(event.newValue === null ? initialValue : readStorage(key, initialValue, normalize))
  })

  useEffect(() => {
    window.addEventListener('storage', syncFromStorage)
    return () => window.removeEventListener('storage', syncFromStorage)
  }, [key])

  return [value, setValue]
}
