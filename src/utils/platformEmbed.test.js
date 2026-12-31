import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildEmbedUrl,
  isPlaylistEmbed,
  parsePlatformUrl,
  requestEmbedSkip,
  setEmbedVolume,
  withAutoplay,
} from './platformEmbed.js'

test('YouTube: все основные форм ссылок дают один id', () => {
  const id = 'dQw4w9WgXcQ'
  const variants = [
    `https://www.youtube.com/watch?v=${id}`,
    `https://youtube.com/watch?v=${id}&list=PL123&t=30`,
    `https://youtu.be/${id}?t=15`,
    `https://m.youtube.com/watch?v=${id}`,
    `https://music.youtube.com/watch?v=${id}`,
    `https://www.youtube.com/shorts/${id}`,
    `https://www.youtube-nocookie.com/embed/${id}`,
    `http://www.youtube.com/v/${id}`,
  ]
  for (const link of variants) {
    const parsed = parsePlatformUrl(link)
    assert.deepEqual(parsed, { platform: 'youtube', id }, link)
  }
})

test('YouTube: не видео (канал, плейлист без v) → null', () => {
  assert.equal(parsePlatformUrl('https://www.youtube.com/channel/UC123'), null)
  assert.equal(parsePlatformUrl('https://www.youtube.com/playlist?list=PL123'), null)
  assert.equal(parsePlatformUrl('https://youtu.be/short-id'), null)
})

test('SoundCloud: трек и сет, но не артист и не поддомен', () => {
  assert.deepEqual(parsePlatformUrl('https://soundcloud.com/forss/flickermood'), {
    platform: 'soundcloud',
    url: 'https://soundcloud.com/forss/flickermood',
  })
  const set = parsePlatformUrl('https://soundcloud.com/forss/sets/sets-1')
  assert.equal(set.platform, 'soundcloud')
  assert.equal(parsePlatformUrl('https://soundcloud.com/forss'), null)
  assert.equal(parsePlatformUrl('https://api.soundcloud.com/tracks/123'), null)
})

test('Spotify: типы ссылок, intl-версия, мусор отбрасывается', () => {
  assert.deepEqual(parsePlatformUrl('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=abc'), {
    platform: 'spotify',
    type: 'track',
    id: '4cOdK2wGLETKBW3PvgPWqT',
  })
  assert.deepEqual(parsePlatformUrl('https://open.spotify.com/intl/ru/album/1DFixLWuPV3zJR6H6v06gE'), {
    platform: 'spotify',
    type: 'album',
    id: '1DFixLWuPV3zJR6H6v06gE',
  })
  assert.equal(parsePlatformUrl('https://open.spotify.com/track/short-id'), null)
  assert.equal(parsePlatformUrl('https://open.spotify.com/user/username'), null)
})

test('Сторонние ссылки и мусор → null', () => {
  assert.equal(parsePlatformUrl('https://example.com/watch?v=dQw4w9WgXcQ'), null)
  assert.equal(parsePlatformUrl('просто текст'), null)
  assert.equal(parsePlatformUrl('ftp://youtu.be/dQw4w9WgXcQ'), null)
})

test('buildEmbedUrl: официальный плеер и autoplay', () => {
  const yt = buildEmbedUrl({ platform: 'youtube', id: 'dQw4w9WgXcQ' })
  assert.equal(yt, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0')
  assert.equal(
    buildEmbedUrl({ platform: 'youtube', id: 'dQw4w9WgXcQ' }, { autoplay: true }),
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&autoplay=1',
  )

  const sc = new URL(
    buildEmbedUrl({ platform: 'soundcloud', url: 'https://soundcloud.com/forss/flickermood' }, { autoplay: true }),
  )
  assert.equal(sc.origin + sc.pathname, 'https://w.soundcloud.com/player/')
  assert.equal(sc.searchParams.get('url'), 'https://soundcloud.com/forss/flickermood')
  assert.equal(sc.searchParams.get('auto_play'), 'true')

  assert.equal(
    buildEmbedUrl({ platform: 'spotify', type: 'track', id: '4cOdK2wGLETKBW3PvgPWqT' }),
    'https://open.spotify.com/embed/track/4cOdK2wGLETKBW3PvgPWqT',
  )
  assert.equal(buildEmbedUrl(null), '')
})

test('withAutoplay: YouTube и SoundCloud запускаются сами, Spotify — нет', () => {
  assert.equal(
    withAutoplay('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0', 'youtube'),
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&autoplay=1&playsinline=1',
  )
  assert.equal(
    withAutoplay('https://w.soundcloud.com/player/?url=x', 'soundcloud'),
    'https://w.soundcloud.com/player/?url=x&auto_play=true',
  )
  assert.equal(
    withAutoplay('https://open.spotify.com/embed/track/abc', 'spotify'),
    'https://open.spotify.com/embed/track/abc',
  )
  assert.equal(withAutoplay('', 'youtube'), '')
})

test('isPlaylistEmbed: только плейлист SoundCloud', () => {
  const set = {
    platform: 'soundcloud',
    embedUrl: 'https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fa%2Fsets%2Fb',
  }
  assert.equal(isPlaylistEmbed(set), true)
  assert.equal(
    isPlaylistEmbed({ ...set, embedUrl: 'https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fa%2Fb' }),
    false,
  )
  assert.equal(isPlaylistEmbed({ ...set, platform: 'youtube' }), false)
  assert.equal(isPlaylistEmbed(null), false)
})

test('requestEmbedSkip: next/prev в SoundCloud, прочее — false', () => {
  const sent = []
  const iframe = { contentWindow: { postMessage: (m, o) => sent.push([JSON.parse(m), o]) } }
  assert.equal(requestEmbedSkip(iframe, 'soundcloud', 1), true)
  assert.equal(requestEmbedSkip(iframe, 'soundcloud', -1), true)
  assert.deepEqual(sent, [
    [{ method: 'next' }, 'https://w.soundcloud.com'],
    [{ method: 'prev' }, 'https://w.soundcloud.com'],
  ])
  assert.equal(requestEmbedSkip(iframe, 'youtube', 1), false)
  assert.equal(requestEmbedSkip(null, 'soundcloud', 1), false)
})

test('setEmbedVolume: отправляет шкалу 0…100, обрезает лишнее, Spotify и пустой iframe — false', () => {
  const sent = []
  const iframe = { contentWindow: { postMessage: (message, origin) => sent.push([JSON.parse(message), origin]) } }
  assert.equal(setEmbedVolume(iframe, 'soundcloud', 0.5), true)
  assert.equal(setEmbedVolume(iframe, 'youtube', 0.756), true)
  assert.equal(setEmbedVolume(iframe, 'soundcloud', 2), true)
  assert.deepEqual(sent, [
    [{ method: 'setVolume', value: 50 }, 'https://w.soundcloud.com'],
    [{ event: 'command', func: 'setVolume', args: [76] }, 'https://www.youtube-nocookie.com'],
    [{ method: 'setVolume', value: 100 }, 'https://w.soundcloud.com'],
  ])
  assert.equal(setEmbedVolume(iframe, 'spotify', 0.5), false)
  assert.equal(setEmbedVolume(null, 'youtube', 0.5), false)
})

test('withAutoplay: SoundCloud красится в акцент темы, мусорный цвет игнорируется', () => {
  const embed = 'https://w.soundcloud.com/player/?url=x'
  assert.equal(withAutoplay(embed, 'soundcloud', '#22c55e'), `${embed}&auto_play=true&theme_color=22c55e`)
  assert.equal(withAutoplay(embed, 'soundcloud', 'red'), `${embed}&auto_play=true`)
  assert.equal(withAutoplay('https://x', 'youtube', '#22c55e'), 'https://x&autoplay=1&playsinline=1')
})
