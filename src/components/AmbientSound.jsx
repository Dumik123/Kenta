import { CloudRain, Headphones, ListMusic, Music, Volume2, VolumeX, Waves } from 'lucide-react'
import { useAmbientSound } from '../hooks/useAmbientSound'
import TrackList from './TrackList'
import TrackPlayer from './TrackPlayer'
import { focusRing } from './styles'
import { Card } from './ui'

const SOUNDS = [
  { id: 'rain', label: 'Дождь', icon: CloudRain },
  { id: 'white', label: 'Белый шум', icon: Waves },
  { id: 'lofi', label: 'Лоу-фай', icon: Music },
]

function EqualizerBars() {
  return (
    <span aria-hidden className="flex h-3 items-center gap-0.5">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="h-full w-0.5 origin-center rounded-full bg-accent-text animate-eq"
          style={{ animationDelay: `${i * 0.18}s` }}
        />
      ))}
    </span>
  )
}

/** Панель звука: синтезированные фоны + плеер своих треков */
export default function AmbientSound() {
  const { kind, volume, toggle, setVolume } = useAmbientSound()

  return (
    <Card>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
          <Headphones className="h-5 w-5" strokeWidth={2.2} />
        </span>
        <div>
          <h2 className="text-lg font-bold tracking-tight">Фоновый звук</h2>
          <p className="text-xs text-muted">Дождь, шум и лоу-фай генерируются прямо в браузере</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {SOUNDS.map(({ id, label, icon: Icon }) => {
          const active = kind === id
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(id)}
              className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border px-2 py-3 transition-all duration-200 active:scale-95 ${focusRing} ${
                active
                  ? 'border-accent/60 bg-accent-soft text-fg'
                  : 'border-line bg-surface-2 text-muted hover:border-muted hover:text-fg'
              }`}
            >
              <Icon className={`h-6 w-6 ${active ? 'text-accent-text' : ''}`} />
              <span className="w-full truncate text-center text-sm font-semibold">{label}</span>
              <span className="flex h-3 items-center">{active && <EqualizerBars />}</span>
            </button>
          )
        })}
      </div>

      <div className="mt-4 flex items-center gap-3">
        {kind ? (
          <Volume2 className="h-4 w-4 shrink-0 text-muted" />
        ) : (
          <VolumeX className="h-4 w-4 shrink-0 text-muted" />
        )}
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          onChange={(event) => setVolume(Number(event.target.value))}
          aria-label="Громкость звука"
          className="w-full cursor-pointer accent-accent"
        />
        <span className="w-10 text-right text-sm tabular-nums text-muted">{Math.round(volume * 100)}%</span>
      </div>

      {/* Свои треки */}
      <div className="my-6 border-t border-line" />
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
          <ListMusic className="h-5 w-5" strokeWidth={2.2} />
        </span>
        <div>
          <h2 className="text-lg font-bold tracking-tight">Мои треки</h2>
          <p className="text-xs text-muted">Своя музыка: ссылки с YouTube, SoundCloud, Spotify и аудиофайлы</p>
        </div>
      </div>
      <div className="mt-4 space-y-4">
        <TrackPlayer />
        <TrackList />
      </div>
    </Card>
  )
}
