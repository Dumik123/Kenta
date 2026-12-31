import { useSyncExternalStore } from 'react'
import { deleteBlob, getBlob, putBlob } from '../utils/blobStore'
import { uid } from '../utils/helpers'
import { readTagsFromFile, readTagsFromUrl } from '../utils/id3'
import {
  buildEmbedUrl,
  fetchEmbedMetadata,
  fallbackTitle,
  KNOWN_CLOSED_HOSTS,
  parsePlatformUrl,
} from '../utils/platformEmbed'
import { readStorage, writeStorage, STORAGE_KEYS } from '../utils/storage'
import { setLibrary } from './useTrackPlayer'

const AUDIO_EXTENSIONS = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i

/** Ссылки на Яндекс Музыку: сервис не отдаёт файлы сторонним приложениям */
const isYandexMusic = (url) => /^https?:\/\/(music\.yandex\.[a-z.]+|[a-z0-9.-]*yandex\.[a-z.]+\/music\/)/i.test(url)

const nameFromUrl = (url) => {
  const last = url.split('#')[0].split('?')[0].split('/').pop() || ''
  try {
    return decodeURIComponent(last).replace(AUDIO_EXTENSIONS, '').trim()
  } catch {
    return last.replace(AUDIO_EXTENSIONS, '').trim()
  }
}

function sanitizeTracks(list) {
  if (!Array.isArray(list)) return []
  return list
    .filter((t) => t && typeof t.id === 'string' && typeof t.title === 'string')
    .map((t) => ({
      id: t.id,
      title: t.title,
      artist: typeof t.artist === 'string' ? t.artist : '',
      lyrics: typeof t.lyrics === 'string' ? t.lyrics : '',
      url: typeof t.url === 'string' ? t.url : '',
      platform: typeof t.platform === 'string' ? t.platform : '',
      embedUrl: typeof t.embedUrl === 'string' ? t.embedUrl : '',
      fileId: typeof t.fileId === 'string' ? t.fileId : '',
      coverUrl: typeof t.coverUrl === 'string' ? t.coverUrl : '',
      coverFileId: typeof t.coverFileId === 'string' ? t.coverFileId : '',
      addedAt: Number(t.addedAt) || 0,
    }))
}

let state = { tracks: [], media: {} }
const listeners = new Set()
let initialized = false

function emit() {
  listeners.forEach((listener) => listener())
  setLibrary(state)
}

function persist() {
  writeStorage(STORAGE_KEYS.tracks, state.tracks)
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const objectUrl = (blob) => URL.createObjectURL(blob)

/** Носители для трека: src — объектный URL файла либо ссылка, обложка — из файла либо по ссылке */
async function buildMedia(track) {
  const media = { src: track.url || '', coverBlob: '', coverUrl: track.coverUrl || '' }
  if (track.fileId) {
    const blob = await getBlob(track.fileId).catch(() => undefined)
    if (blob) media.src = objectUrl(blob)
  }
  if (track.coverFileId) {
    const blob = await getBlob(track.coverFileId).catch(() => undefined)
    if (blob) media.coverBlob = objectUrl(blob)
  }
  return media
}

async function init() {
  if (initialized) return
  initialized = true
  const tracks = readStorage(STORAGE_KEYS.tracks, [], sanitizeTracks)
  state = { tracks, media: {} }
  emit()
  const entries = await Promise.all(tracks.map(async (track) => [track.id, await buildMedia(track)]))
  state = { ...state, media: Object.fromEntries(entries) }
  emit()
}

function probeAudio(src, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const element = new Audio()
    element.preload = 'metadata'
    const fail = (code) => {
      clearTimeout(timer)
      element.removeAttribute('src')
      element.load()
      reject(new Error(code))
    }
    const timer = setTimeout(() => fail('TIMEOUT'), timeoutMs)
    element.onloadedmetadata = () => {
      clearTimeout(timer)
      element.removeAttribute('src')
      element.load()
      resolve({ duration: element.duration })
    }
    element.onerror = () => fail('UNLOADABLE')
    element.src = src
  })
}

async function addCover(track, media, picture) {
  if (!picture) return
  const key = `cover:${track.id}`
  try {
    await putBlob(key, picture)
    track.coverFileId = key
    media.coverBlob = objectUrl(picture)
  } catch {
    /* IndexedDB недоступен — обложка просто не сохранится */
  }
}

function commit(track, media) {
  state = { tracks: [...state.tracks, track], media: { ...state.media, [track.id]: media } }
  persist()
  emit()
  return track
}

/** Добавляет трек по прямой ссылке на аудиофайл. Бросает Error с кодом: INVALID_URL, YANDEX, UNLOADABLE, TIMEOUT */
async function addFromUrl({ url, title = '', artist = '' }) {
  const trimmed = url.trim()
  if (!/^https?:\/\/\S+$/i.test(trimmed)) throw new Error('INVALID_URL')
  if (isYandexMusic(trimmed)) throw new Error('YANDEX')
  await probeAudio(trimmed)

  const tags = await readTagsFromUrl(trimmed).catch(() => ({}))
  const track = {
    id: uid(),
    title: title.trim() || tags.title || nameFromUrl(trimmed) || 'Трек',
    artist: artist.trim() || tags.artist || '',
    lyrics: tags.lyrics || '',
    url: trimmed,
    platform: '',
    embedUrl: '',
    fileId: '',
    coverUrl: '',
    coverFileId: '',
    addedAt: Date.now(),
  }
  const media = { src: trimmed, coverBlob: '', coverUrl: '' }
  await addCover(track, media, tags.picture)
  return commit(track, media)
}

/**
 * Добавляет трек по ссылке любого вида: распознаёт YouTube / SoundCloud / Spotify
 * (официальный встроенный плеер + метаданные oEmbed), а остальное пробует как прямую ссылку на аудиофайл.
 * Бросает Error с кодом: INVALID_URL, YANDEX, UNSUPPORTED_PLATFORM, UNLOADABLE, TIMEOUT
 */
async function addFromLink({ url, title = '' }) {
  const trimmed = url.trim()
  if (!/^https?:\/\/\S+$/i.test(trimmed)) throw new Error('INVALID_URL')
  if (isYandexMusic(trimmed)) throw new Error('YANDEX')

  const parsed = parsePlatformUrl(trimmed)
  if (parsed) {
    const meta = await fetchEmbedMetadata(parsed, trimmed)
    const track = {
      id: uid(),
      title: title.trim() || meta.title || fallbackTitle(parsed),
      artist: meta.artist,
      lyrics: '',
      url: '',
      platform: parsed.platform,
      embedUrl: buildEmbedUrl(parsed),
      fileId: '',
      coverUrl: meta.thumbnail,
      coverFileId: '',
      addedAt: Date.now(),
    }
    return commit(track, { src: '', coverBlob: '', coverUrl: track.coverUrl })
  }

  const host = new URL(trimmed).hostname.replace(/^www\./i, '').toLowerCase()
  if (KNOWN_CLOSED_HOSTS.some((closed) => host === closed || host.endsWith(`.${closed}`))) {
    throw new Error('UNSUPPORTED_PLATFORM')
  }
  return addFromUrl({ url: trimmed, title })
}

/** Добавляет трек из локального файла: метаданные и обложка читаются из тегов, файл хранится в IndexedDB */
async function addFromFile(file) {
  if (!file.type.startsWith('audio/') && !AUDIO_EXTENSIONS.test(file.name)) throw new Error('NOT_AUDIO')
  const tags = await readTagsFromFile(file).catch(() => ({}))
  const id = uid()
  const fileId = `audio:${id}`
  await putBlob(fileId, file) // бросит ошибку, если хранилище недоступно

  const track = {
    id,
    title: tags.title || file.name.replace(/\.[^.]+$/, '').trim() || 'Трек',
    artist: tags.artist || '',
    lyrics: tags.lyrics || '',
    url: '',
    platform: '',
    embedUrl: '',
    fileId,
    coverUrl: '',
    coverFileId: '',
    addedAt: Date.now(),
  }
  const media = { src: objectUrl(file), coverBlob: '', coverUrl: '' }
  await addCover(track, media, tags.picture)
  return commit(track, media)
}

function updateTrack(id, patch) {
  const track = state.tracks.find((t) => t.id === id)
  if (!track) return
  const next = {
    ...track,
    title: patch.title?.trim() || track.title,
    artist: patch.artist?.trim() ?? track.artist,
    lyrics: patch.lyrics ?? track.lyrics,
    coverUrl: patch.coverUrl?.trim() ?? track.coverUrl,
  }
  const media = { ...state.media[id], coverUrl: next.coverUrl }
  state = { tracks: state.tracks.map((t) => (t.id === id ? next : t)), media: { ...state.media, [id]: media } }
  persist()
  emit()
}

function removeTrack(id) {
  const track = state.tracks.find((t) => t.id === id)
  const media = state.media[id]
  if (media?.src.startsWith('blob:')) URL.revokeObjectURL(media.src)
  if (media?.coverBlob.startsWith('blob:')) URL.revokeObjectURL(media.coverBlob)
  if (track?.fileId) deleteBlob(track.fileId).catch(() => {})
  if (track?.coverFileId) deleteBlob(track.coverFileId).catch(() => {})
  state = {
    tracks: state.tracks.filter((t) => t.id !== id),
    media: Object.fromEntries(Object.entries(state.media).filter(([key]) => key !== id)),
  }
  persist()
  emit()
}

init()

/**
 * Библиотека пользовательских треков: список, носители (src, обложки) и действия.
 * Метаданные хранятся в localStorage, файлы — в IndexedDB.
 */
export function useTrackLibrary() {
  const snapshot = useSyncExternalStore(subscribe, () => state)
  return { ...snapshot, addFromLink, addFromUrl, addFromFile, updateTrack, removeTrack }
}
