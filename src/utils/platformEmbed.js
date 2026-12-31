/*
 * Поддержка внешних площадок: YouTube, SoundCloud и Spotify официально разрешают
 * встраивать свой плеер (iframe) и отдают метаданные через oEmbed.
 * Извлекать аудиофайл напрямую эти сервисы не позволяют — поэтому такие ссылки
 * добавляются как «встроенный трек», который играет в плеере площадки.
 */

import { parseHex, relativeLuminance } from './color.js'

export const PLATFORM_LABELS = { youtube: 'YouTube', soundcloud: 'SoundCloud', spotify: 'Spotify' }

/** Площадки без официального встраивания — чтобы объяснить пользователю сразу, а не после неудачной загрузки */
export const KNOWN_CLOSED_HOSTS = [
  'vk.com',
  'music.apple.com',
  'deezer.com',
  'tidal.com',
  'music.amazon.com',
  'bandcamp.com',
  'zvuk.com',
  'music.yandex.ru',
  'music.yandex.com',
]

const YT_ID = /^[A-Za-z0-9_-]{11}$/
const SPOTIFY_TYPES = ['track', 'album', 'playlist', 'episode', 'show']
const YT_HOSTS = ['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'youtu.be']

/**
 * Разбирает ссылку на трек с поддерживаемой площадки.
 * @returns {null | { platform: 'youtube', id: string } | { platform: 'soundcloud', url: string } | { platform: 'spotify', type: string, id: string }}
 */
export function parsePlatformUrl(rawUrl) {
  let url
  try {
    url = new URL(String(rawUrl).trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const host = url.hostname.replace(/^www\./i, '').toLowerCase()
  const segments = url.pathname.split('/').filter(Boolean)

  if (YT_HOSTS.includes(host)) {
    let id = host === 'youtu.be' ? segments[0] : url.searchParams.get('v') || ''
    if (!id && ['shorts', 'embed', 'live', 'v'].includes(segments[0])) id = segments[1] || ''
    return YT_ID.test(id) ? { platform: 'youtube', id } : null
  }

  if (host === 'soundcloud.com') {
    if (segments.length < 2) return null
    return { platform: 'soundcloud', url: `https://soundcloud.com/${segments.map(encodeURIComponent).join('/')}` }
  }

  if (host === 'open.spotify.com') {
    // Ссылки вида open.spotify.com/intl/ru/track/<id>
    if (segments[0] === 'intl' && segments.length === 4) {
      const [, , type, id] = segments
      return SPOTIFY_TYPES.includes(type) && /^[A-Za-z0-9]{22}$/.test(id) ? { platform: 'spotify', type, id } : null
    }
    if (segments.length === 2 && SPOTIFY_TYPES.includes(segments[0]) && /^[A-Za-z0-9]{22}$/.test(segments[1])) {
      return { platform: 'spotify', type: segments[0], id: segments[1] }
    }
    return null
  }

  return null
}

/** Официальный адрес встроенного плеера площадки */
export function buildEmbedUrl(parsed, { autoplay = false } = {}) {
  switch (parsed?.platform) {
    case 'youtube':
      return `https://www.youtube-nocookie.com/embed/${parsed.id}?rel=0${autoplay ? '&autoplay=1' : ''}`
    case 'soundcloud': {
      const params = new URLSearchParams({ url: parsed.url, visual: 'false', show_comments: 'false', sharing: 'false' })
      if (autoplay) params.set('auto_play', 'true')
      return `https://w.soundcloud.com/player/?${params.toString()}`
    }
    case 'spotify':
      return `https://open.spotify.com/embed/${parsed.type}/${parsed.id}`
    default:
      return ''
  }
}

/** Обложка YouTube не требует запроса — адрес известен из id видео */
const youtubeThumbnail = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`

async function fetchJson(url, timeoutMs = 8000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) return null
    const data = await response.json()
    return data && typeof data === 'object' ? data : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const noembedUrl = (link) => `https://noembed.com/embed?url=${encodeURIComponent(link)}`

/**
 * Название, исполнитель и обложка через oEmbed площадки (запасной вариант — noembed).
 * Возвращает { title, artist, thumbnail } или null, если метаданные получить не удалось.
 */
export async function fetchEmbedMetadata(parsed, rawUrl) {
  let canonical = rawUrl
  if (parsed.platform === 'youtube') canonical = `https://www.youtube.com/watch?v=${parsed.id}`
  if (parsed.platform === 'soundcloud') canonical = parsed.url
  if (parsed.platform === 'spotify') canonical = `https://open.spotify.com/${parsed.type}/${parsed.id}`

  let data = null
  try {
    if (parsed.platform === 'youtube') {
      data =
        (await fetchJson(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(canonical)}`)) ??
        (await fetchJson(noembedUrl(canonical)))
    } else if (parsed.platform === 'soundcloud') {
      data =
        (await fetchJson(`https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(parsed.url)}`)) ??
        (await fetchJson(noembedUrl(parsed.url)))
    } else if (parsed.platform === 'spotify') {
      data =
        (await fetchJson(`https://open.spotify.com/oembed?url=${encodeURIComponent(canonical)}`)) ??
        (await fetchJson(noembedUrl(canonical)))
    }
  } catch {
    data = null
  }
  if (!data || data.error) data = {}

  const thumbnail =
    (typeof data.thumbnail_url === 'string' && data.thumbnail_url) ||
    (parsed.platform === 'youtube' ? youtubeThumbnail(parsed.id) : '')

  return {
    title: typeof data.title === 'string' ? data.title : '',
    artist: typeof data.author_name === 'string' ? data.author_name : '',
    thumbnail,
  }
}

/** Заглушка названия, когда метаданные недоступны */
export function fallbackTitle(parsed) {
  if (parsed.platform === 'youtube') return 'Видео с YouTube'
  if (parsed.platform === 'soundcloud') return 'Трек с SoundCloud'
  if (parsed.platform === 'spotify') return 'Трек из Spotify'
  return 'Трек'
}

/** Акцент текущей темы сайта (цвет кнопок, ссылок) — для окрашивания встроенных плееров */
export function siteAccent() {
  if (typeof window === 'undefined') return ''
  return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
}

/** Тёмная ли тема сайта: фон темнее серой середины. Для встроенного окна это и есть «тёмная схема» */
export function isDarkTheme() {
  if (typeof window === 'undefined') return true
  const rgb = parseHex(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())
  return rgb ? relativeLuminance(rgb) < 0.5 : true
}

/**
 * Цветовая схема для <iframe> площадок. Браузер передаёт её встроенному окну как
 * prefers-color-scheme, поэтому плеер, умеющий тёмный вид (SoundCloud), переключается сам.
 */
export function embedColorScheme(dark) {
  return dark ? 'dark' : 'light'
}

/**
 * Адрес плеера для запуска по клику: добавляет автозапуск, чтобы после нажатия
 * «Слушать» трек начинал играть сам, а не ждал второго клика внутри плеера площадки.
 * Spotify автозапуск не разрешает — там запускать нужно внутри его плеера.
 * SoundCloud красится в акцент темы сайта, чтобы плеер не выбивался из оформления.
 */
export function withAutoplay(embedUrl, platform, accent = '') {
  if (!embedUrl) return ''
  if (platform === 'youtube') return `${embedUrl}&autoplay=1&playsinline=1`
  if (platform === 'soundcloud') {
    const color = /^#[0-9a-f]{6}$/i.test(accent) ? `&theme_color=${accent.slice(1)}` : ''
    return `${embedUrl}&auto_play=true${color}`
  }
  return embedUrl
}

/** Кому отправлять команду «играть» через postMessage (страховка к параметру автозапуска) */
const EMBED_ORIGIN = { youtube: 'https://www.youtube-nocookie.com', soundcloud: 'https://w.soundcloud.com' }

/** Дублирует запуск плеера площадки сообщением — на случай, если браузер проигнорировал autoplay */
export function requestEmbedPlay(iframe, platform) {
  const origin = EMBED_ORIGIN[platform]
  if (!origin || !iframe?.contentWindow) return
  const message =
    platform === 'soundcloud'
      ? JSON.stringify({ method: 'play' })
      : JSON.stringify({ event: 'command', func: 'playVideo', args: '' })
  // Плееру нужно время, чтобы обработать загрузку и подписаться на сообщения
  setTimeout(() => {
    try {
      iframe.contentWindow.postMessage(message, origin)
    } catch {
      /* плеер уже закрыт */
    }
  }, 400)
}

/** Плейлист SoundCloud: внутри одного встроенного плеера много треков, и их можно листать */
export function isPlaylistEmbed(track) {
  return track?.platform === 'soundcloud' && track.embedUrl.includes('%2Fsets%2F')
}

/**
 * Следующий или предыдущий трек внутри плейлиста SoundCloud.
 * @returns {boolean} удалось ли отправить команду
 */
export function requestEmbedSkip(iframe, platform, direction) {
  const origin = EMBED_ORIGIN[platform]
  if (origin !== 'https://w.soundcloud.com' || !iframe?.contentWindow) return false
  try {
    iframe.contentWindow.postMessage(JSON.stringify({ method: direction < 0 ? 'prev' : 'next' }), origin)
    return true
  } catch {
    return false
  }
}

/**
 * Громкость встроенного плеера площадки (0…1 → их шкала 0…100).
 * Spotify не отдаёт управление громкостью — там она только на панели его плеера.
 * @returns {boolean} удалось ли отправить команду
 */
export function setEmbedVolume(iframe, platform, volume) {
  const origin = EMBED_ORIGIN[platform]
  if (!origin || !iframe?.contentWindow) return false
  const value = Math.round(Math.min(1, Math.max(0, Number(volume) || 0)) * 100)
  const message =
    platform === 'soundcloud'
      ? JSON.stringify({ method: 'setVolume', value })
      : JSON.stringify({ event: 'command', func: 'setVolume', args: [value] })
  try {
    iframe.contentWindow.postMessage(message, origin)
    return true
  } catch {
    return false
  }
}
