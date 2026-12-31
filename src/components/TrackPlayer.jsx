import { useEffect, useMemo, useRef, useState } from 'react'
import { MicVocal, Pause, Play, Repeat, Repeat1, RotateCcw, RotateCw, SkipBack, SkipForward } from 'lucide-react'
import { useTrackLibrary } from '../hooks/useTrackLibrary'
import { useTrackPlayer } from '../hooks/useTrackPlayer'
import { currentLineIndex, parseLyrics } from '../utils/lrc'
import { formatClock } from '../utils/helpers'
import { Button, Cover } from './ui'

const REPEAT_LABELS = { off: 'Без повтора', all: 'Повторять все', one: 'Повтор трека' }
const SKIP_SECONDS = 15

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
            lyrics.synced && index === activeIndex ? 'text-lg font-bold text-accent-text' : lyrics.synced ? 'text-muted' : 'text-fg'
          }`}
        >
          {line.text}
        </li>
      ))}
    </ul>
  )
}

/** Мини-плеер текущего трека: обложка, перемотка, повтор, текст песни */
export default function TrackPlayer() {
  const player = useTrackPlayer()
  const { tracks, media } = useTrackLibrary()
  const [lyricsOpen, setLyricsOpen] = useState(false)

  const track = tracks.find((t) => t.id === player.currentId)
  const lyrics = useMemo(() => parseLyrics(track?.lyrics), [track?.lyrics])

  if (!track) return null

  const sources = media[track.id] ?? {}
  const cover = sources.coverUrl || sources.coverBlob
  const index = tracks.indexOf(track)
  const duration = player.duration || 0
  const progress = duration ? (Math.min(player.time, duration) / duration) * 100 : 0
  const activeIndex = lyrics.synced ? currentLineIndex(lyrics.lines, player.time) : -1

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
            <Button variant="ghost" size="iconSm" shape="round" onClick={() => player.step(-1)} disabled={index <= 0} aria-label="Предыдущий трек">
              <SkipBack className="h-4 w-4 fill-current" />
            </Button>
            <Button variant="ghost" size="iconSm" shape="round" onClick={() => player.skip(-SKIP_SECONDS)} disabled={!duration} aria-label={`Назад на ${SKIP_SECONDS} секунд`}>
              <RotateCcw className="h-4 w-4" />
            </Button>
            <Button shape="round" onClick={player.toggle} aria-label={player.playing ? 'Пауза' : 'Играть'}>
              {player.playing ? <Pause className="h-6 w-6" fill="currentColor" /> : <Play className="h-6 w-6 translate-x-0.5" fill="currentColor" />}
            </Button>
            <Button variant="ghost" size="iconSm" shape="round" onClick={() => player.skip(SKIP_SECONDS)} disabled={!duration} aria-label={`Вперёд на ${SKIP_SECONDS} секунд`}>
              <RotateCw className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="iconSm" shape="round" onClick={() => player.step(1)} disabled={index >= tracks.length - 1} aria-label="Следующий трек">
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
          </div>
        </div>
      </div>
      {lyricsOpen && <LyricsPanel lyrics={lyrics} activeIndex={activeIndex} />}
    </div>
  )
}
