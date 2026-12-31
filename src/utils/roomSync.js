/*
 * Комната друзей: кто онлайн и общий расчёт чеков.
 * Ничего не знает про WebRTC — говорит с внешним миром через «транспорт»
 * (объект с ready / send / leave), поэтому в тестах работает с фейковым транспортом.
 */
// С расширением: этот файл импортируют тесты под Node
import {
  createTombstones,
  describeRoomError,
  mergeSplits,
  rankFriends,
  sanitizePresence,
  sanitizeSplit,
} from './friends.js'

export const PRESENCE_ACTION = 'presence'
export const SPLIT_ACTION = 'split'
/** Как часто напоминать о себе — на случай потерянного сообщения */
export const HEARTBEAT_MS = 30000
/** Слишком долго висеть на «Подключаемся…» тоже не стоит */
export const CONNECT_TIMEOUT_MS = 20000

const IDLE = { status: 'idle', code: null, notice: null, friends: [] }

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'timeout' })), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

/**
 * @param {object} options
 * @param {Function} options.connect — (code, handlers) => транспорт или промис транспорта
 * @param {Function} [options.onSplitChanged] — друг прислал чеки, которых у нас нет: сюда приходит уже слитый расчёт
 */
export function createRoomSync({
  connect,
  onSplitChanged = () => {},
  heartbeatMs = HEARTBEAT_MS,
  connectTimeoutMs = CONNECT_TIMEOUT_MS,
  setHeartbeat = setInterval,
  clearHeartbeat = clearInterval,
}) {
  const listeners = new Set()
  const peers = new Map() // peerId → userId: у одного человека могут быть открыты две вкладки
  const friends = new Map() // userId → карточка
  let state = IDLE
  let connection = null
  let presence = null
  let split = null
  let heartbeat = null
  let attempt = 0 // номер попытки подключения: ответ от уже покинутой комнаты игнорируем

  const emit = (patch) => {
    state = { ...state, ...patch }
    listeners.forEach((listener) => listener(state))
  }
  const publishFriends = () => emit({ friends: rankFriends([...friends.values()]) })
  const stopHeartbeat = () => {
    if (heartbeat !== null) clearHeartbeat(heartbeat)
    heartbeat = null
  }
  const startHeartbeat = () => {
    stopHeartbeat()
    heartbeat = setHeartbeat(() => {
      if (presence) send(PRESENCE_ACTION, presence)
    }, heartbeatMs)
  }

  const send = (action, data, target) => {
    if (!connection) return
    try {
      // send возвращает промис; если канал уже закрыт — просто забываем
      Promise.resolve(connection.send(action, data, target)).catch(() => {})
    } catch {
      /* то же самое, но синхронно */
    }
  }

  const dropPeer = (peerId) => {
    const userId = peers.get(peerId)
    peers.delete(peerId)
    // Человек уходит из списка, только когда закрыта последняя его вкладка
    if (userId !== undefined && ![...peers.values()].includes(userId)) {
      friends.delete(userId)
      publishFriends()
    }
  }

  const handlers = {
    onPeerJoin(peerId, userId) {
      peers.set(peerId, userId ?? peerId)
      // Новичку сразу отправляем свою карточку и общий расчёт — иначе он будет ждать первого изменения
      if (presence) send(PRESENCE_ACTION, presence, peerId)
      if (split) send(SPLIT_ACTION, split, peerId)
    },
    onPeerLeave: dropPeer,
    onMessage(action, data, context = {}) {
      if (action === PRESENCE_ACTION) {
        const card = sanitizePresence(data)
        if (!card) return
        const userId = context.userId ?? peers.get(context.peerId) ?? context.peerId
        if (context.peerId && !peers.has(context.peerId)) peers.set(context.peerId, userId)
        friends.set(userId, { ...card, id: userId })
        publishFriends()
      } else if (action === SPLIT_ACTION) {
        const remote = sanitizeSplit(data)
        if (!remote) return
        // Слияние делает тот, кто получил. Разошлём дальше, только если появилось новое, —
        // иначе два друга будут вечно обмениваться одним и тем же
        const merged = mergeSplits(split ?? createTombstones(), remote)
        if (merged.changed) onSplitChanged(merged)
      }
    },
    onError(message) {
      emit({ notice: message })
    },
  }

  const disconnect = () => {
    stopHeartbeat()
    const old = connection
    connection = null
    peers.clear()
    friends.clear()
    if (old)
      Promise.resolve()
        .then(() => old.leave())
        .catch(() => {})
  }

  const api = {
    get state() {
      return state
    },
    subscribe(listener) {
      listeners.add(listener)
      listener(state)
      return () => listeners.delete(listener)
    },
    /** Обновить свою карточку и разослать друзьям */
    setPresence(next) {
      presence = next
      if (state.status === 'online') send(PRESENCE_ACTION, next)
    },
    /** Запомнить свой расчёт и разослать друзьям */
    setSplit(next) {
      split = next
      if (state.status === 'online') send(SPLIT_ACTION, next)
    },
    async join(code) {
      api.leave()
      const ticket = ++attempt
      emit({ status: 'connecting', code, notice: null, friends: [] })

      let linked
      try {
        linked = await withTimeout(
          Promise.resolve().then(() => connect(code, handlers)),
          connectTimeoutMs,
        )
      } catch (error) {
        if (ticket === attempt) emit({ status: 'error', notice: describeRoomError(error) })
        return
      }
      if (ticket !== attempt) {
        // Пока подключались — уже вышли или вошли в другую комнату
        Promise.resolve()
          .then(() => linked.leave())
          .catch(() => {})
        return
      }
      connection = linked
      try {
        await withTimeout(Promise.resolve(linked.ready), connectTimeoutMs)
      } catch (error) {
        if (ticket !== attempt) return
        disconnect()
        emit({ status: 'error', notice: describeRoomError(error) })
        return
      }
      if (ticket !== attempt) return
      emit({ status: 'online' })
      if (presence) send(PRESENCE_ACTION, presence)
      if (split) send(SPLIT_ACTION, split)
      startHeartbeat()
    },
    leave() {
      attempt += 1
      disconnect()
      if (state.status !== IDLE.status || state.code !== null) emit({ ...IDLE })
    },
  }
  return api
}
