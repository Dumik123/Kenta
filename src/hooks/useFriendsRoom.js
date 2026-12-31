import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { localDateKey } from '../utils/helpers'
import { makePresence, normalizeRoomCode } from '../utils/friends'
import { createRoomSync } from '../utils/roomSync'
import { connectTrystero } from '../utils/trysteroTransport'
import { STORAGE_KEYS } from '../utils/storage'
import { usePersistentState } from './usePersistentState'
import { getRoomInvite } from './useSharedSplit'

/**
 * Комната друзей: подключение, карточка «кто чем занят» и общий расчёт чеков.
 * Код комнаты и имя лежат в localStorage — после перезагрузки вы снова в той же комнате.
 *
 * @param {object} props
 * @param {string} props.name — имя, под которым вас видят друзья
 * @param {{ mode: string, endsAt: number | null } | null} props.timer — что идёт на таймере
 * @param {object} props.stats — статистика фокус-сессий
 * @param {{ members: array, expenses: array, tombstones: object }} props.split — свой расчёт
 * @param {Function} props.onMergedSplit — друг прислал чеки, которых у нас нет (уже слитые с нашими)
 */
export function useFriendsRoom({ name, timer, stats, split, onMergedSplit }) {
  // Пришли по приглашению, а своей комнаты нет — эта и станет нашей
  const [code, setCode] = usePersistentState(STORAGE_KEYS.room, getRoomInvite(), normalizeRoomCode)
  // Приглашение читаем один раз за загрузку: если уже сидим в другой комнате, предложим перейти
  const [invite] = useState(() => getRoomInvite())

  const sync = useMemo(
    () => createRoomSync({ connect: connectTrystero, onSplitChanged: onMergedSplit }),
    [onMergedSplit],
  )
  const [room, setRoom] = useState(sync.state)
  useEffect(() => sync.subscribe(setRoom), [sync])

  // Входим только с именем — иначе друзья увидят пустую карточку
  useEffect(() => {
    if (!code || !name) return undefined
    sync.join(code)
    return () => sync.leave()
  }, [sync, code, name])

  // Свой расчёт всегда держим в движке наготове: он уйдёт друзьям при входе и при каждом изменении
  const snapshot = useMemo(
    () => ({ members: split.members, expenses: split.expenses, tombstones: split.tombstones }),
    [split.members, split.expenses, split.tombstones],
  )
  useEffect(() => {
    sync.setSplit(snapshot)
  }, [sync, snapshot])

  const dateKey = localDateKey()
  const self = useMemo(() => makePresence({ name, timer, stats, dateKey }), [name, timer, stats, dateKey])
  const publish = useEffectEvent(() => sync.setPresence(self))
  // Карточка уходит друзьям при каждом изменении имени, таймера или статистики
  useEffect(() => {
    publish()
  }, [code, name, timer, stats, dateKey])

  return {
    ...room,
    code,
    invite,
    self,
    join: setCode,
    leave: () => setCode(null),
    reconnect: () => sync.join(code),
  }
}
