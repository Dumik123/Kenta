import { useEffect, useRef, useState } from 'react'
import { copyText } from '../utils/helpers'

const RESET_MS = 2000

/**
 * Копирование в буфер с обратной связью.
 * copyState: idle | failed | kind — тот ярлык, который передали в copy(): по нему кнопка понимает, что скопировали именно её
 */
export function useCopy() {
  const [copyState, setCopyState] = useState('idle')
  // Что не удалось скопировать автоматически — показываем, чтобы скопировали руками
  const [manualText, setManualText] = useState('')
  const timer = useRef(null)

  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async (text, kind = 'copied') => {
    clearTimeout(timer.current)
    const ok = await copyText(text)
    setCopyState(ok ? kind : 'failed')
    setManualText(ok ? '' : text)
    if (ok) timer.current = setTimeout(() => setCopyState('idle'), RESET_MS)
  }

  return { copyState, manualText, copy }
}
