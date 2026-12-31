import { useRef, useState } from 'react'
import { Check, Link, ListMusic, LoaderCircle, Pause, Pencil, Play, Plus, Upload } from 'lucide-react'
import { useTrackLibrary } from '../hooks/useTrackLibrary'
import { useTrackPlayer } from '../hooks/useTrackPlayer'
import { splitLinks } from '../utils/helpers'
import { PLATFORM_LABELS } from '../utils/platformEmbed'
import { inputClass } from './styles'
import { Button, ConfirmButton, Cover, EmptyState, Field } from './ui'

const ERROR_MESSAGES = {
  INVALID_URL: 'Введите ссылку, начинающуюся с http:// или https://',
  YANDEX:
    'Ссылки на Яндекс Музыку не воспроизводятся — сервис закрыт для сторонних приложений. Поддерживаются SoundCloud, YouTube, Spotify и прямые ссылки на аудиофайлы.',
  UNSUPPORTED_PLATFORM:
    'Эта площадка не открывает свой плеер для сторонних приложений. Поддерживаются YouTube, SoundCloud, Spotify и прямые ссылки на аудиофайлы.',
  UNLOADABLE: 'По этой ссылке не удалось загрузить аудио. Нужна прямая ссылка на файл (mp3, m4a…), а не на страницу.',
  TIMEOUT: 'Сервер слишком долго не отвечает',
  NOT_AUDIO: 'Это не аудиофайл',
}

const errorMessage = (error) => ERROR_MESSAGES[error?.message] ?? 'Не удалось добавить трек'

function TrackEditForm({ track, onSave, onCancel }) {
  const [title, setTitle] = useState(track.title)
  const [artist, setArtist] = useState(track.artist)
  const [coverUrl, setCoverUrl] = useState(track.coverUrl)
  const [lyrics, setLyrics] = useState(track.lyrics)
  const id = `edit-${track.id}`

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (title.trim()) onSave({ title, artist, coverUrl, lyrics })
      }}
      className="space-y-3"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Название" htmlFor={`${id}-title`}>
          <input
            id={`${id}-title`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className={inputClass}
            maxLength={120}
          />
        </Field>
        <Field label="Исполнитель" htmlFor={`${id}-artist`}>
          <input
            id={`${id}-artist`}
            value={artist}
            onChange={(event) => setArtist(event.target.value)}
            className={inputClass}
            maxLength={120}
          />
        </Field>
      </div>
      <Field
        label="Ссылка на обложку"
        htmlFor={`${id}-cover`}
        hint="Прямая ссылка на картинку — заменит обложку из файла"
      >
        <input
          id={`${id}-cover`}
          value={coverUrl}
          onChange={(event) => setCoverUrl(event.target.value)}
          placeholder="https://…/cover.jpg"
          className={inputClass}
        />
      </Field>
      <Field
        label="Текст песни"
        htmlFor={`${id}-lyrics`}
        hint="Обычный текст или LRC с метками времени [мм:сс] — тогда строки будут подсвечиваться под музыку"
      >
        <textarea
          id={`${id}-lyrics`}
          value={lyrics}
          onChange={(event) => setLyrics(event.target.value)}
          rows={5}
          placeholder="[00:12.50] Первая строка…"
          className={`${inputClass} h-auto resize-y py-3 leading-relaxed`}
        />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!title.trim()}>
          <Check className="h-4 w-4" /> Сохранить
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Отмена
        </Button>
      </div>
    </form>
  )
}

/** Список своих треков и форма добавления (по ссылке или из файла) */
export default function TrackList() {
  const { tracks, media, addFromLink, addFromFile, updateTrack, removeTrack } = useTrackLibrary()
  const player = useTrackPlayer()
  const [mode, setMode] = useState('url')
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState(null)
  const fileInput = useRef(null)

  const run = async (work) => {
    setBusy(true)
    setError('')
    try {
      const track = await work()
      setUrl('')
      setTitle('')
      player.playTrack(track.id)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  // Несколько ссылок добавляются по очереди; неудачные остаются в поле, чтобы их можно было поправить
  const submitUrl = async (event) => {
    event.preventDefault()
    const links = splitLinks(url)
    const failed = []
    let added = 0
    let last = null
    setBusy(true)
    setError('')
    for (const link of links) {
      try {
        last = await addFromLink({ url: link, title: links.length === 1 ? title : '' })
        added += 1
      } catch (err) {
        failed.push({ link, reason: errorMessage(err) })
      }
    }
    setBusy(false)
    setUrl(failed.map((f) => f.link).join('\n'))
    if (added === 1) setTitle('')
    if (last && added > 0) player.playTrack(last.id)
    if (failed.length > 0) {
      const list = failed.map((f) => `• ${f.link} — ${f.reason}`).join('\n')
      setError(
        added > 0
          ? `Добавлено: ${added}. Не получилось (${failed.length}):\n${list}`
          : failed.length === 1
            ? failed[0].reason
            : `Не получилось (${failed.length}):\n${list}`,
      )
    }
  }

  const onFile = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) run(() => addFromFile(file))
  }

  return (
    <div className="space-y-4">
      {/* Добавление */}
      <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
        <div className="flex gap-2">
          {[
            { id: 'url', label: 'По ссылке', icon: Link },
            { id: 'file', label: 'С файла', icon: Upload },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => {
                setMode(id)
                setError('')
              }}
              className={`flex cursor-pointer items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                mode === id ? 'bg-accent-soft text-fg' : 'text-muted hover:text-fg'
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        {mode === 'url' ? (
          <form onSubmit={submitUrl} className="mt-3 flex flex-col gap-2 sm:flex-row">
            <textarea
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              onKeyDown={(event) => {
                // Enter отправляет форму, перенос строки — через Shift+Enter, как в мессенджерах
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
              rows={2}
              placeholder="Ссылка: YouTube, SoundCloud, Spotify или mp3-файл. Можно несколько — каждая с новой строки"
              aria-label="Ссылка на аудиофайл"
              className={`${inputClass} h-auto resize-y py-3 leading-relaxed`}
            />
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Название (необязательно)"
              aria-label="Название трека"
              maxLength={120}
              disabled={splitLinks(url).length > 1}
              className={`${inputClass} sm:max-w-[13rem]`}
            />
            <Button type="submit" disabled={busy || !url.trim()} className="shrink-0">
              {busy ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}
              {busy ? 'Добавляю…' : 'Добавить'}
            </Button>
          </form>
        ) : (
          <div className="mt-3 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line p-5 text-center">
            <Upload className="h-6 w-6 text-muted" />
            <p className="text-sm text-muted">
              MP3, M4A, OGG, WAV, FLAC — название, обложка и текст подтянутся из файла
            </p>
            <Button variant="ghost" onClick={() => fileInput.current?.click()} disabled={busy}>
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Выбрать файл
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept="audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac"
              hidden
              onChange={onFile}
            />
          </div>
        )}

        {error && (
          <p role="alert" className="mt-2 animate-fade-up whitespace-pre-line break-words text-sm text-danger">
            {error}
          </p>
        )}
        <p className="mt-2 text-xs text-muted">
          SoundCloud играет сразу внутри приложения. YouTube и Spotify — в своём встроенном плеере (YouTube может
          потребовать вход в Google). Файлы и прямые ссылки на mp3 получают полный плеер с перемоткой. Несколько ссылок
          можно вставить сразу — каждая с новой строки; плейлист SoundCloud добавляется его ссылкой.
        </p>
      </div>

      {/* Список */}
      {tracks.length === 0 ? (
        <EmptyState
          icon={ListMusic}
          title="Своих треков пока нет"
          hint="Вставьте ссылку с YouTube, SoundCloud или Spotify, добавьте mp3-файл или прямую ссылку на аудио"
        />
      ) : (
        <ul className="space-y-2">
          {tracks.map((track) => {
            const sources = media[track.id] ?? {}
            const active = player.currentId === track.id
            return (
              <li
                key={track.id}
                className={`animate-fade-up rounded-2xl border p-3 transition-colors ${
                  active ? 'border-accent/60 bg-accent-soft/50' : 'border-line bg-surface-2/60 hover:border-muted'
                }`}
              >
                {editingId === track.id ? (
                  <TrackEditForm
                    track={track}
                    onCancel={() => setEditingId(null)}
                    onSave={(patch) => {
                      updateTrack(track.id, patch)
                      setEditingId(null)
                    }}
                  />
                ) : (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => (active ? player.toggle() : player.playTrack(track.id))}
                      aria-label={active && player.playing ? `Пауза: ${track.title}` : `Играть: ${track.title}`}
                      className="group relative cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
                    >
                      <Cover
                        src={sources.coverUrl || sources.coverBlob}
                        alt=""
                        className="h-12 w-12 transition-transform group-hover:scale-105"
                      />
                      <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/45 text-white">
                        {active && (player.playing || player.embedPlaying) ? (
                          <Pause className="h-5 w-5" fill="currentColor" />
                        ) : (
                          <Play className="h-5 w-5" fill="currentColor" />
                        )}
                      </span>
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{track.title}</p>
                      <p className="truncate text-sm text-muted">
                        {track.artist || 'Без исполнителя'}
                        {track.platform && (
                          <span className="ml-2 inline-block rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent-text">
                            {PLATFORM_LABELS[track.platform]}
                          </span>
                        )}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="iconSm"
                      shape="round"
                      onClick={() => setEditingId(track.id)}
                      aria-label={`Изменить трек: ${track.title}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <ConfirmButton onConfirm={() => removeTrack(track.id)} title={`Удалить трек: ${track.title}`} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
