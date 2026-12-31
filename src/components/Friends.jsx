import { useEffect, useMemo, useState } from 'react'
import {
  Check,
  Circle,
  Coffee,
  Copy,
  Crown,
  HeartHandshake,
  Radio,
  Target,
  UserPlus,
  Users,
  WifiOff,
} from 'lucide-react'
import { useCopy } from '../hooks/useCopy'
import { formatMinutes, formatTime, pluralRu } from '../utils/helpers'
import { formatRoomCode, inviteUrl, NAME_LIMIT, normalizeRoomCode, presenceStatus, rankFriends } from '../utils/friends'
import CopyFallback from './CopyFallback'
import { inputClass } from './styles'
import { Avatar, Button, Card, CardHeader, ConfirmButton, EmptyState } from './ui'

const PERSON = ['человек', 'человека', 'человек']
const DAY = ['день', 'дня', 'дней']
const SESSION = ['сессия', 'сессии', 'сессий']
const STATUS_LABELS = { focus: 'Фокус', break: 'Перерыв', longBreak: 'Длинный перерыв' }

/** «Сейчас» каждую секунду — чтобы обратный отсчёт у работающих таймеров друзей тикал */
function useClock() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}

function FriendRow({ friend, index, now, leading }) {
  const status = presenceStatus(friend, now)
  const StatusIcon = status ? (status.mode === 'focus' ? Target : Coffee) : Circle
  return (
    <li
      className={`flex animate-fade-up items-center gap-3 rounded-2xl border p-3 ${
        friend.self ? 'border-accent/50 bg-accent-soft/40' : 'border-line bg-surface-2/60'
      }`}
    >
      <Avatar name={friend.name} seed={index} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 font-semibold">
          {leading && (
            <Crown className="h-4 w-4 shrink-0 text-accent-text" aria-label="Больше всех сфокусировался сегодня" />
          )}
          <span className="truncate">{friend.name}</span>
          {friend.self && (
            <span className="shrink-0 rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent-fg">
              вы
            </span>
          )}
        </p>
        <p
          className={`mt-0.5 flex items-center gap-1.5 text-xs ${
            status?.mode === 'focus' ? 'font-semibold text-accent-text' : 'text-muted'
          }`}
        >
          <StatusIcon className="h-3.5 w-3.5 shrink-0" />
          {status ? `${STATUS_LABELS[status.mode]} · ${formatTime(status.secondsLeft)}` : 'Свободен'}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="font-bold tabular-nums">{formatMinutes(friend.minutes)}</p>
        <p className="text-xs text-muted">
          {friend.streak > 0
            ? `🔥 ${friend.streak} ${pluralRu(friend.streak, DAY)}`
            : `${friend.sessions} ${pluralRu(friend.sessions, SESSION)}`}
        </p>
      </div>
    </li>
  )
}

/**
 * Вкладка «Друзья»: комната без сервера и список тех, кто в ней.
 * room — из useFriendsRoom: { status, code, notice, friends, invite, self, join, leave, reconnect }
 */
export default function Friends({ room, name, onNameChange, onCreate }) {
  const { status, code, notice, friends, invite, self, join, leave, reconnect } = room
  const { copyState, manualText, copy } = useCopy()
  const [draft, setDraft] = useState('')
  const now = useClock()
  // При выходе код сбрасывается раньше, чем статус комнаты успевает стать «idle», — в этот кадр комнату не показываем
  const inRoom = Boolean(code)

  // В таблице — вы и друзья, сверху тот, кто сфокусировался больше всех
  const rows = useMemo(
    () => rankFriends([...(name ? [{ ...self, id: 'self', self: true }] : []), ...friends]),
    [name, self, friends],
  )
  const draftCode = normalizeRoomCode(draft)

  const submitCode = (event) => {
    event.preventDefault()
    if (draftCode && name) join(draftCode)
  }

  const copyInvite = () => copy(inviteUrl(window.location.origin, window.location.pathname, code), 'copied')

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
      <Card>
        <CardHeader
          icon={HeartHandshake}
          title="Друзья"
          subtitle="Видите, кто фокусируется, и делите чеки вместе — браузеры соединяются напрямую, без сервера"
        />

        <label className="block">
          <span className="mb-2 block text-sm font-semibold text-muted">Ваше имя</span>
          <input
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
            maxLength={NAME_LIMIT}
            placeholder="Как к вам обращаться"
            autoComplete="nickname"
            className={inputClass}
          />
        </label>

        {/* Пришли по приглашению, пока сидим в другой комнате */}
        {invite && invite !== code && status !== 'connecting' && (
          <div
            role="alertdialog"
            aria-labelledby="room-invite-title"
            className="mt-4 flex animate-fade-up flex-col gap-3 rounded-2xl border border-accent/30 bg-accent-soft/60 p-4 sm:flex-row sm:items-center"
          >
            <p id="room-invite-title" className="min-w-0 flex-1">
              <span className="block font-semibold">Вас пригласили в комнату</span>
              <span className="font-mono text-lg font-bold tracking-[0.2em]">{formatRoomCode(invite)}</span>
            </p>
            <Button size="sm" onClick={() => join(invite)} disabled={!name}>
              Перейти
            </Button>
          </div>
        )}

        {status === 'idle' && !code && (
          <>
            <Button className="mt-4 w-full" disabled={!name} onClick={onCreate}>
              <UserPlus className="h-5 w-5" /> Создать комнату
            </Button>
            <div className="my-4 flex items-center gap-3 text-xs text-muted">
              <span className="h-px flex-1 bg-line" />
              или войти по коду
              <span className="h-px flex-1 bg-line" />
            </div>
            <form onSubmit={submitCode} className="flex gap-2">
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="ABCD-EFGH"
                aria-label="Код комнаты"
                maxLength={12}
                autoComplete="off"
                className={`${inputClass} font-mono uppercase tracking-[0.3em] placeholder:tracking-[0.3em]`}
              />
              <Button type="submit" variant="ghost" disabled={!name || !draftCode}>
                Войти
              </Button>
            </form>
            <p className="mt-3 text-xs text-muted">
              Создайте комнату и отправьте друзьям ссылку — они увидят вас и смогут добавить чеки к общему расчёту.
            </p>
          </>
        )}

        {status === 'idle' && code && (
          <p className="mt-4 rounded-2xl border border-line bg-surface-2/60 p-4 text-sm">
            Введите имя — и вы окажетесь в комнате <b className="font-mono tracking-[0.2em]">{formatRoomCode(code)}</b>
          </p>
        )}

        {inRoom && status === 'connecting' && (
          <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface-2/60 p-4">
            <p className="flex items-center gap-2 text-sm">
              <Radio className="h-4 w-4 shrink-0 animate-pulse text-accent-text" />
              Подключаемся к комнате <b className="font-mono tracking-[0.2em]">{formatRoomCode(code)}</b>…
            </p>
            <Button variant="ghost" size="sm" onClick={leave}>
              Отмена
            </Button>
          </div>
        )}

        {inRoom && status === 'error' && (
          <div role="alert" className="mt-4 rounded-2xl border border-danger/40 bg-danger/10 p-4">
            <p className="flex items-center gap-2 font-semibold text-danger">
              <WifiOff className="h-4 w-4 shrink-0" /> {notice}
            </p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={reconnect}>
                Повторить
              </Button>
              <Button size="sm" variant="ghost" onClick={leave}>
                Отмена
              </Button>
            </div>
          </div>
        )}

        {inRoom && status === 'online' && (
          <>
            <div className="mt-4 rounded-2xl border border-accent/30 bg-accent-soft/60 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">Код комнаты</p>
              <p className="mt-1 font-mono text-2xl font-bold tracking-[0.2em] sm:text-3xl">{formatRoomCode(code)}</p>
              <Button size="sm" className="mt-3" onClick={copyInvite}>
                {copyState === 'copied' ? (
                  <>
                    <Check className="h-4 w-4" /> Скопировано
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" /> Ссылка-приглашение
                  </>
                )}
              </Button>
              {copyState === 'failed' && <CopyFallback text={manualText} />}
            </div>
            <p className="mt-3 text-xs text-muted">
              Пока вы в комнате, расчёт чеков общий: друзья видят тех же участников и чеки, а изменения синхронизируются
              сами. Всё хранится только в браузерах — сервера нет.
            </p>
            <div className="mt-3 flex justify-end">
              <ConfirmButton onConfirm={leave} title="Выйти из комнаты" confirmText="Точно выйти?" variant="danger">
                Выйти из комнаты
              </ConfirmButton>
            </div>
          </>
        )}

        {notice && inRoom && status === 'online' && (
          <p role="status" className="mt-3 text-xs text-muted">
            {notice}
          </p>
        )}
      </Card>

      <Card>
        <CardHeader
          icon={Users}
          title="Кто онлайн"
          subtitle={
            rows.length
              ? `${rows.length} ${pluralRu(rows.length, PERSON)}: кто сколько сфокусировался сегодня`
              : 'Здесь появятся друзья из комнаты — с таймерами и фокусом за сегодня'
          }
        />
        {rows.length === 0 ? (
          <EmptyState icon={Users} title="Пока никого" hint="Создайте комнату и отправьте друзьям ссылку-приглашение" />
        ) : (
          <ul className="space-y-2">
            {rows.map((friend, index) => (
              <FriendRow
                key={friend.id}
                friend={friend}
                index={index}
                now={now}
                leading={index === 0 && friend.minutes > 0}
              />
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
