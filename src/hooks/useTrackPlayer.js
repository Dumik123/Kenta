import { useSyncExternalStore } from 'react'
import { getVolume, stopAmbient } from '../utils/audio'
import { clamp } from '../utils/helpers'
import { readStorage, writeStorage, STORAGE_KEYS } from '../utils/storage'

export const REPEAT_MODES = ['off', 'all', 'one']

const saved = readStorage(STORAGE_KEYS.player, {}, (value) => (value && typeof value === 'object' ? value : {}))

let audio = null
// Библиотека треков регистрируется сюда из useTrackLibrary (чтобы не плодить циклический импорт)
let library = { tracks: [], media: {} }
let state = {
  currentId: typeof saved.currentId === 'string' ? saved.currentId : null,
  playing: false,
  time: 0,
  duration: 0,
  repeat: REPEAT_MODES.includes(saved.repeat) ? saved.repeat : 'all',
  error: false,
  // Для трека с площадки: true — её встроенный плеер открыт и играет
  embedPlaying: false,
}
const listeners = new Set()

function update(patch) {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

function persist() {
  writeStorage(STORAGE_KEYS.player, { currentId: state.currentId, repeat: state.repeat })
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const indexOfCurrent = () => library.tracks.findIndex((t) => t.id === state.currentId)

function ensureAudio() {
  if (audio) return audio
  audio = new Audio()
  audio.preload = 'metadata'
  audio.addEventListener('timeupdate', () => update({ time: audio.currentTime }))
  audio.addEventListener('durationchange', () => {
    update({ duration: Number.isFinite(audio.duration) ? audio.duration : 0 })
  })
  audio.addEventListener('play', () => update({ playing: true }))
  audio.addEventListener('pause', () => update({ playing: false }))
  audio.addEventListener('ended', onEnded)
  audio.addEventListener('error', () => {
    // error срабатывает и при очистке src — реагируем только на реальный источник
    if (state.currentId && audio.getAttribute('src')) update({ playing: false, error: true })
  })
  installMediaSessionHandlers()
  return audio
}

function updateMediaSession() {
  try {
    if (!('mediaSession' in navigator)) return
    const track = library.tracks.find((t) => t.id === state.currentId)
    const media = library.media[state.currentId]
    const cover = media?.coverUrl || media?.coverBlob
    // У встроенных треков playback идёт в плеере площадки — системные кнопки не действуют
    if (!track || track.platform || !cover) {
      navigator.mediaSession.metadata = null
      return
    }
    navigator.mediaSession.metadata =
      typeof MediaMetadata === 'function'
        ? new MediaMetadata({
            title: track.title,
            artist: track.artist || 'SquadHub',
            album: 'SquadHub',
            artwork: [{ src: cover, sizes: '512x512' }],
          })
        : null
  } catch {
    /* Media Session не критичен */
  }
}

function installMediaSessionHandlers() {
  try {
    if (!('mediaSession' in navigator)) return
    navigator.mediaSession.setActionHandler('play', () => toggle())
    navigator.mediaSession.setActionHandler('pause', () => pauseTrack())
    navigator.mediaSession.setActionHandler('nexttrack', () => step(1))
    navigator.mediaSession.setActionHandler('previoustrack', () => step(-1))
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (details.seekTime !== undefined) seek(details.seekTime)
    })
  } catch {
    /* не все действия поддерживаются */
  }
}

function stop() {
  if (audio) {
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }
  update({ currentId: null, playing: false, time: 0, duration: 0, error: false, embedPlaying: false })
  persist()
  updateMediaSession()
}

export function playTrack(id) {
  const track = library.tracks.find((t) => t.id === id)
  if (!track) return
  if (track.platform) {
    // Встроенный трек: останавливаем аудио-плеер и фоновый звук, открываем плеер площадки
    if (audio && !audio.paused) audio.pause()
    stopAmbient()
    update({ currentId: id, playing: false, time: 0, duration: 0, error: false, embedPlaying: true })
    persist()
    updateMediaSession()
    return
  }
  const media = library.media[id]
  if (!media?.src) return
  const current = ensureAudio()
  stopAmbient()
  if (state.currentId !== id || current.getAttribute('src') !== media.src) {
    current.src = media.src
    current.currentTime = 0
    update({ time: 0, duration: 0, error: false, embedPlaying: false })
  }
  current.loop = state.repeat === 'one'
  current.volume = getVolume()
  current.play().catch(() => update({ playing: false }))
  update({ currentId: id })
  persist()
  updateMediaSession()
}

export function toggle() {
  if (!state.currentId) return
  const track = library.tracks.find((t) => t.id === state.currentId)
  if (track?.platform) {
    update({ embedPlaying: !state.embedPlaying })
    return
  }
  if (audio && !audio.paused) audio.pause()
  else playTrack(state.currentId)
}

export function pauseTrack() {
  if (audio && !audio.paused) audio.pause()
}

export function seek(time) {
  if (!audio || !state.duration) return
  audio.currentTime = clamp(time, 0, state.duration)
  update({ time: audio.currentTime })
}

export function skip(delta) {
  if (audio) seek(audio.currentTime + delta)
}

export function step(direction) {
  const next = indexOfCurrent() + direction
  const track = library.tracks[next]
  if (track) playTrack(track.id)
}

function onEnded() {
  const index = indexOfCurrent()
  const isLast = index === -1 || index === library.tracks.length - 1
  if (isLast && state.repeat === 'off') {
    update({ playing: false, time: 0 })
    return
  }
  playTrack(library.tracks[(index + 1) % library.tracks.length].id)
}

export function setRepeat(mode) {
  if (!REPEAT_MODES.includes(mode)) return
  if (audio) audio.loop = mode === 'one'
  update({ repeat: mode })
  persist()
}

export function cycleRepeat() {
  setRepeat(state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off')
}

export function setPlayerVolume(value) {
  if (audio) audio.volume = value
}

/** Вызывается библиотекой при каждом изменении списка треков */
export function setLibrary(next) {
  library = next
  if (!state.currentId) return
  const track = library.tracks.find((t) => t.id === state.currentId)
  if (!track) {
    stop()
    return
  }
  if (track.platform) {
    // Встроенный трек — аудио-элемент не нужен, но после перезагрузки не автозапускаем его
    update({ embedPlaying: false, playing: false })
    updateMediaSession()
    return
  }
  // После перезагрузки страницы восстанавливаем текущий трек (без автозапуска)
  const media = library.media[state.currentId]
  if (!media?.src) {
    stop()
    return
  }
  const current = ensureAudio()
  if (current.getAttribute('src') !== media.src) {
    current.src = media.src
    current.loop = state.repeat === 'one'
    current.volume = getVolume()
  }
  updateMediaSession()
}

export function useTrackPlayer() {
  const snapshot = useSyncExternalStore(subscribe, () => state)
  return { ...snapshot, playTrack, toggle, seek, skip, step, cycleRepeat }
}
