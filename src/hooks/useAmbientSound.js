import { useSyncExternalStore } from 'react'
import { setAmbientVolume, startAmbient, stopAmbient } from '../utils/audio'

let state = { kind: null, volume: 0.5 }
const listeners = new Set()

function update(next) {
  state = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Единое на всё приложение состояние фонового звука.
 * Живёт в модуле, а не в компоненте, чтобы звук не обрывался при переключении вкладок.
 */
export function useAmbientSound() {
  const { kind, volume } = useSyncExternalStore(subscribe, () => state)

  return {
    kind,
    volume,
    toggle(nextKind) {
      if (kind === nextKind) {
        stopAmbient()
        update({ ...state, kind: null })
      } else {
        startAmbient(nextKind, state.volume)
        update({ ...state, kind: nextKind })
      }
    },
    setVolume(next) {
      setAmbientVolume(next)
      update({ ...state, volume: next })
    },
  }
}
