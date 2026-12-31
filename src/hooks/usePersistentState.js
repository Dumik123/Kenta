import { useEffect, useState } from 'react'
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

  useEffect(() => {
    const sync = (event) => {
      if (event.key !== key) return
      setValue(event.newValue === null ? initialValue : readStorage(key, initialValue, normalize))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])

  return [value, setValue]
}
