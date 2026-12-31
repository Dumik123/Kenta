import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  MicVocal,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
} from 'lucide-react'
import { useAmbientSound } from '../hooks/useAmbientSound'
import { useTrackLibrary } from '../hooks/useTrackLibrary'
import { useTrackPlayer } from '../hooks/useTrackPlayer'
import { getVolume } from '../utils/audio'
import {
  embedColorScheme,
  isDarkTheme,
  isPlaylistEmbed,
  PLATFORM_LABELS,
  requestEmbedPlay,
  requestEmbedSkip,
  setEmbedVolume,
  siteAccent,
  withAutoplay,
} from '../utils/platformEmbed'
import { currentLineIndex, parseLyrics } from '../utils/lrc'
import { formatClock } from '../utils/helpers'
import { Button, Cover } from './ui'

const REPEAT_LABELS = { off: 'Без повтора', all: 'Повторять все', one: 'Повтор трека' }
const SKIP_SECONDS = 15

/**
 * Акцент текущей темы, обновляется сразу при смене темы — в том числе из другой вкладки.
 * Тема пишется инлайн-стилем на <html>, поэтому следим за его атрибутами.
 */
function useSiteAccent() {
  return useSyncExternalStore(subscribeAccent, siteAccent, () => '')
}

/** Тёмная ли тема сайта — чтобы встроенное окно площадки получило ту же цветовую схему */
function useSiteDark() {
  return useSyncExternalStore(subscribeAccent, isDarkTheme, () => true)
}

function subscribeAccent(onChange) {
  if (typeof MutationObserver === 'undefined') return () => {}
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme'] })
  return () => observer.disconnect()
}

/** Честные подсказки: у каждой площадки свои ограничения на встроенный плеер */
const EMBED_NOTES = {
  youtube: {
    paused:
      "Нажмите «Слушать» — трек заиграет прямо здесь, в плеере YouTube. YouTube пропускает встроенное воспроизведение только после входа в аккаунт Google в этом браузере; иначе показывает «Sign in to confirm you're not a bot» или «Video unavailable».",
    playing:
      "Играет внутри приложения. Если плеер показывает «Sign in to confirm you're not a bot» или «Video unavailable» — YouTube требует вход в аккаунт Google или запретил встраивание этого видео. Громкость — ползунком на сайте, перемотка и повтор — на панели плеера.",
  },
  soundcloud: {
    paused:
      'Нажмите «Слушать» — трек заиграет сразу, прямо внутри приложения. Громкость — ползунком на сайте, перемотка и повтор — на панели плеера.',
    playing:
      'Играет внутри приложения — на SoundCloud переходить не нужно. Громкость — ползунком на сайте, перемотка и повтор — на панели плеера.',
  },
  soundcloudPlaylist: {
    paused:
      'Нажмите «Слушать» — плейлист заиграет сразу, прямо внутри приложения. Треки листаются кнопками здесь или в списке самого плеера.',
    playing:
      'Плейлист играет внутри приложения. Треки листаются кнопками ← → здесь или в списке самого плеера. Громкость — ползунком на сайте.',
  },
  spotify: {
    paused:
      'Нажмите «Слушать» — откроется плеер Spotify. Без подписки Premium он играет только 30-секундный фрагмент; запуск — кнопкой внутри самого плеера.',
    playing:
      'Плеер Spotify внутри приложения. Если стоит «Preview», без Premium играет только фрагмент — нажмите play внутри плеера.',
  },
}

function LyricsPanel({ lyrics, activeIndex }) {
  const listRef = useRef(null)

  // Держим текущую строку по центру
  useEffect(() => {
    const list = listRef.current
    const line = list?.children[activeIndex]
    if (!list || !line) return
    list.scrollTo({ top: line.offsetTop - list.clientHeight / 2 + line.clientHeight / 2, behavior: 'smooth' })
  }, [activeIndex])

  if (lyrics.lines.length === 0) {
    return <p className="mt-4 text-sm text-muted">Текста нет — добавьте его в настройках трека (иконка карандаша).</p>
  }
  return (
    <ul
      ref={listRef}
      className="relative mt-4 max-h-64 space-y-2 overflow-y-auto rounded-2xl border border-line bg-surface-2 p-4 text-center text-base leading-relaxed"
    >
      {lyrics.lines.map((line, index) => (
        <li
          key={index}
          className={`transition-all duration-300 ${
            lyrics.synced && index === activeIndex
              ? 'text-lg font-bold text-accent-text'
              : lyrics.synced
                ? 'text-muted'
                : 'text-fg'
          }`}
        >
          {line.text}
        </li>
      ))}
    </ul>
  )
}

/** Ползунок громкости трека: общий для своих файлов и встроенных площадок */
function VolumeControl({ iframeRef, platform, active }) {
  const { volume, setVolume } = useAmbientSound()

  // Своим файлам громкость ставит сам плеер (useTrackPlayer), а площадке её нужно отправить
  const supportsEmbed = platform === 'youtube' || platform === 'soundcloud'
  useEffect(() => {
    if (supportsEmbed && active) setEmbedVolume(iframeRef.current, platform, volume)
  }, [volume, active, supportsEmbed, platform, iframeRef])
  return (
    <label className="flex items-center gap-2 text-muted">
      <Volume2 className="h-4 w-4 shrink-0" />
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={volume}
        onChange={(event) => setVolume(Number(event.target.value))}
        aria-label="Громкость трека"
        className="w-28 cursor-pointer accent-accent"
      />
      <span className="w-9 text-right text-xs tabular-nums text-muted">{Math.round(volume * 100)}%</span>
    </label>
  )
}

function EmbedPlayer({ track, player, index, total, cover, lyrics, onLyrics, lyricsOpen }) {
  const iframeRef = useRef(null)
  const volumeSupported = track.platform === 'youtube' || track.platform === 'soundcloud'
  // В плейлисте SoundCloud треков много внутри одного плеера: листаем их и показываем список плеера целиком
  const playlist = isPlaylistEmbed(track)
  const accent = useSiteAccent()
  const colorScheme = embedColorScheme(useSiteDark())
  const notes = playlist ? EMBED_NOTES.soundcloudPlaylist : EMBED_NOTES[track.platform]
  const skipInPlaylist = (direction) => requestEmbedSkip(iframeRef.current, track.platform, direction)
  const heightClass =
    track.platform === 'youtube'
      ? 'aspect-video'
      : track.platform === 'soundcloud'
        ? playlist
          ? 'h-[300px] sm:h-[450px]'
          : 'h-40'
        : /\/embed\/(track|episode)\//.test(track.embedUrl)
          ? 'h-[152px]'
          : 'h-[360px'

  return (
    <div className="animate-fade-up rounded-2xl border border-line bg-surface-2/60 p-4">
      <div className="flex gap-4">
        <Cover src={cover} alt={track.title} className="h-20 w-20 sm:h-24 sm:w-24" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-lg font-bold">{track.title}</p>
          </div>
          <p className="truncate text-muted">{track.artist || 'Неизвестный исполнитель'}</p>
          <span className="mt-1 inline-block rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent-text">
            {PLATFORM_LABELS[track.platform]}
          </span>

          <div className="mt-3 flex items-center justify-center gap-2">
            {playlist ? (
              <Button
                variant="ghost"
                size="iconSm"
                shape="round"
                onClick={() => skipInPlaylist(-1)}
                disabled={!player.embedPlaying}
                aria-label="Предыдущий трек плейлиста"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="iconSm"
                shape="round"
                onClick={() => player.step(-1)}
                disabled={index <= 0}
                aria-label="Предыдущий трек"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </Button>
            )}
            <Button
              shape="round"
              onClick={player.toggle}
              aria-label={
                player.embedPlaying
                  ? `Остановить трек с ${PLATFORM_LABELS[track.platform]}`
                  : `Слушать на ${PLATFORM_LABELS[track.platform]}`
              }
            >
              {player.embedPlaying ? (
                <Square className="h-5 w-5" fill="currentColor" />
              ) : (
                <Play className="h-6 w-6 translate-x-0.5" fill="currentColor" />
              )}
            </Button>
            {playlist ? (
              <Button
                variant="ghost"
                size="iconSm"
                shape="round"
                onClick={() => skipInPlaylist(1)}
                disabled={!player.embedPlaying}
                aria-label="Следующий трек плейлиста"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="iconSm"
                shape="round"
                onClick={() => player.step(1)}
                disabled={index >= total - 1}
                aria-label="Следующий трек"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </Button>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
            <Button variant="ghost" size="sm" onClick={onLyrics} aria-pressed={lyricsOpen}>
              <MicVocal className="h-4 w-4" /> Текст
            </Button>
            {volumeSupported ? (
              <VolumeControl iframeRef={iframeRef} platform={track.platform} active={player.embedPlaying} />
            ) : (
              <span className="text-xs text-muted">Громкость — на панели плеера</span>
            )}
          </div>
        </div>
      </div>

      {player.embedPlaying ? (
        <>
          <div className={`mt-4 overflow-hidden rounded-2xl border border-line ${heightClass}`}>
            <iframe
              ref={iframeRef}
              key={track.embedUrl}
              src={withAutoplay(track.embedUrl, track.platform, accent)}
              style={{ colorScheme }}
              title={`Плеер ${PLATFORM_LABELS[track.platform]}: ${track.title}`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              onLoad={(event) => {
                requestEmbedPlay(event.currentTarget, track.platform)
                if (volumeSupported) {
                  // Плеер площадки применяет громкость только после того, как сам инициализируется
                  const frame = event.currentTarget
                  setTimeout(() => setEmbedVolume(frame, track.platform, getVolume()), 500)
                }
              }}
              className="h-full w-full border-0"
            />
          </div>
          <p className="mt-2 text-center text-xs text-muted">{notes?.playing}</p>
        </>
      ) : (
        <p className="mt-3 text-center text-xs text-muted">{notes?.paused}</p>
      )}

      {lyricsOpen && <LyricsPanel lyrics={lyrics} activeIndex={-1} />}
    </div>
  )
}

/** Мини-плеер текущего трека: обложка, перемотка, повтор, текст песни */
export default function TrackPlayer() {
  const player = useTrackPlayer()
  const { tracks, media } = useTrackLibrary()
  const [lyricsOpen, setLyricsOpen] = useState(false)

  const track = tracks.find((t) => t.id === player.currentId)
  const rawLyrics = useMemo(() => parseLyrics(track?.lyrics), [track?.lyrics])

  if (!track) return null

  const sources = media[track.id] ?? {}
  const cover = sources.coverUrl || sources.coverBlob
  const index = tracks.indexOf(track)

  if (track.platform) {
    // У встроенного трека нет currentTime — строки не подсвечиваем
    const lyrics = { ...rawLyrics, synced: false }
    return (
      <EmbedPlayer
        track={track}
        player={player}
        index={index}
        total={tracks.length}
        cover={cover}
        lyrics={lyrics}
        lyricsOpen={lyricsOpen}
        onLyrics={() => setLyricsOpen((open) => !open)}
      />
    )
  }

  const duration = player.duration || 0
  const progress = duration ? (Math.min(player.time, duration) / duration) * 100 : 0
  const activeIndex = rawLyrics.synced ? currentLineIndex(rawLyrics.lines, player.time) : -1

  return (
    <div className="animate-fade-up rounded-2xl border border-line bg-surface-2/60 p-4">
      <div className="flex gap-4">
        <Cover src={cover} alt={track.title} className="h-20 w-20 sm:h-24 sm:w-24" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-bold">{track.title}</p>
          <p className="truncate text-muted">{track.artist || 'Неизвестный исполнитель'}</p>
          {player.error && (
            <p className="mt-1 text-xs font-medium text-danger">Не удалось воспроизвести — файл недоступен</p>
          )}

          {/* Перемотка */}
          <div className="mt-3 flex items-center gap-2 text-xs tabular-nums text-muted">
            <span className="w-8 text-right">{formatClock(player.time)}</span>
            <input
              type="range"
              className="seek-range flex-1"
              min={0}
              max={duration}
              step={0.1}
              value={Math.min(player.time, duration)}
              disabled={!duration}
              onChange={(event) => player.seek(Number(event.target.value))}
              aria-label="Перемотка"
              style={{ background: `linear-gradient(to right, var(--accent) ${progress}%, var(--line) ${progress}%)` }}
            />
            <span className="w-8">{formatClock(duration)}</span>
          </div>

          {/* Управление */}
          <div className="mt-2 flex items-center justify-center gap-1 sm:gap-2">
            <Button
              variant="ghost"
              size="iconSm"
              shape="round"
              onClick={() => player.step(-1)}
              disabled={index <= 0}
              aria-label="Предыдущий трек"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </Button>
            <Button
              variant="ghost"
              size="iconSm"
              shape="round"
              onClick={() => player.skip(-SKIP_SECONDS)}
              disabled={!duration}
              aria-label={`Назад на ${SKIP_SECONDS} секунд`}
            >
              <RotateCcw className="h-4 w-4" />
            </Button>
            <Button shape="round" onClick={player.toggle} aria-label={player.playing ? 'Пауза' : 'Играть'}>
              {player.playing ? (
                <Pause className="h-6 w-6" fill="currentColor" />
              ) : (
                <Play className="h-6 w-6 translate-x-0.5" fill="currentColor" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="iconSm"
              shape="round"
              onClick={() => player.skip(SKIP_SECONDS)}
              disabled={!duration}
              aria-label={`Вперёд на ${SKIP_SECONDS} секунд`}
            >
              <RotateCw className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="iconSm"
              shape="round"
              onClick={() => player.step(1)}
              disabled={index >= tracks.length - 1}
              aria-label="Следующий трек"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </Button>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={player.cycleRepeat}
              aria-label={`Повтор: ${REPEAT_LABELS[player.repeat]}. Нажмите, чтобы изменить`}
              className={player.repeat === 'off' ? 'text-muted' : 'text-accent-text'}
            >
              {player.repeat === 'one' ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
              {REPEAT_LABELS[player.repeat]}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setLyricsOpen((open) => !open)} aria-pressed={lyricsOpen}>
              <MicVocal className="h-4 w-4" /> Текст
            </Button>
            <VolumeControl />
          </div>
        </div>
      </div>
      {lyricsOpen && <LyricsPanel lyrics={rawLyrics} activeIndex={activeIndex} />}
    </div>
  )
}
