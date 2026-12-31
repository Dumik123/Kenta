import assert from 'node:assert/strict'
import test from 'node:test'
import { createTombstones, makePresence } from './friends.js'
import { createRoomSync, PRESENCE_ACTION, SPLIT_ACTION } from './roomSync.js'

/** Даём всем микротаскам и таймерам выполниться */
const settle = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Фейковая сеть: комнаты по коду, все «вкладки» внутри одной процедуры.
 * transport — как вкладка браузера: send доставляет peers, leave сообщает им об уходе.
 */
function createHub({ failCodes = [] } = {}) {
  const rooms = new Map()
  let nextId = 1
  let deliveries = 0
  // Страховка от зацикливания: если друзья обмениваются одним и тем же бесконечно — тест падает, а не висит
  const deliver = (fn) =>
    queueMicrotask(() => {
      if (++deliveries > 2000) throw new Error('слишком много сообщений — сеть зациклилась')
      fn()
    })
  const connect = async (code, handlers, userId) => {
    if (failCodes.includes(code)) throw Object.assign(new Error('relay down'), { code: 'relay-failed' })
    const id = `p${nextId++}`
    const room = rooms.get(code) ?? new Map()
    rooms.set(code, room)
    const connection = {
      id,
      userId: userId ?? `u-${id}`,
      handlers,
      ready: Promise.resolve(),
      send(action, data, target) {
        if (room.get(id) !== connection) return // уже вышли
        for (const peer of target ? [room.get(target)] : [...room.values()]) {
          if (!peer || peer === connection) continue
          const payload = structuredClone(data)
          const from = { peerId: id, userId: connection.userId }
          deliver(() => peer.handlers.onMessage(action, payload, from))
        }
      },
      async leave() {
        if (room.get(id) !== connection) return
        room.delete(id)
        for (const peer of room.values()) deliver(() => peer.handlers.onPeerLeave(id))
      },
    }
    room.set(id, connection)
    for (const peer of room.values()) {
      if (peer === connection) continue
      const joined = { id, userId: connection.userId }
      const present = { id: peer.id, userId: peer.userId }
      deliver(() => peer.handlers.onPeerJoin(joined.id, joined.userId))
      deliver(() => connection.handlers.onPeerJoin(present.id, present.userId))
    }
    return connection
  }
  return { connect }
}

/** Один «человек»: своя копия расчёта и движок синхронизации — как в приложении */
function createPeer(hub, members = [], expenses = [], { userId } = {}) {
  let local = { members, expenses, tombstones: createTombstones() }
  const incoming = []
  const sync = createRoomSync({
    connect: (code, handlers) => hub.connect(code, handlers, userId),
    // Сердцебиение не планируем: иначе таймер не даст процессу тестов завершиться
    setHeartbeat: () => 1,
    clearHeartbeat: () => {},
    onSplitChanged: (merged) => {
      incoming.push(merged)
      local = merged
      sync.setSplit(merged) // приложение сохранило — движок рассылает всем
    },
  })
  return {
    sync,
    incoming,
    get local() {
      return local
    },
    change(next) {
      local = { ...local, ...next }
      sync.setSplit(local)
    },
    async enter(code, name = 'Друг') {
      sync.setSplit(local)
      sync.setPresence(makePresence({ name, timer: null, stats: {}, dateKey: '2026-12-31' }))
      await sync.join(code)
      await settle()
    },
  }
}

const ids = (split) => ({
  members: split.members.map((m) => m.id),
  expenses: split.expenses.map((e) => e.id),
})
const sortedIds = (split) => ({ members: [...ids(split).members].sort(), expenses: [...ids(split).expenses].sort() })
const expense = (id, payerId, participantIds, createdAt = 1) => ({
  id,
  payerId,
  participantIds,
  amount: 100,
  description: '',
  createdAt,
})
const names = (peer) => peer.sync.state.friends.map((friend) => friend.name)

test('новичок получает общий расчёт, а его чеки добавляются всем — и никто не зацикливается', async () => {
  const hub = createHub()
  const anna = createPeer(hub, [{ id: 'a', name: 'Анна' }], [expense('a1', 'a', ['a'])])
  await anna.enter('ABCDEFGH', 'Анна')
  assert.equal(anna.sync.state.status, 'online')

  const boris = createPeer(hub, [{ id: 'b', name: 'Борис' }], [expense('b1', 'b', ['b'], 2)])
  await boris.enter('ABCDEFGH', 'Борис')

  const expected = { members: ['a', 'b'], expenses: ['a1', 'b1'] }
  // Порядок участников у каждого свой (свои — первыми), поэтому сравниваем как множества
  assert.deepEqual(sortedIds(boris.local), expected, 'у Бориса — общие чеки')
  assert.deepEqual(sortedIds(anna.local), expected, 'у Анны — общие чеки')
  assert.deepEqual(ids(boris.local).expenses, ['a1', 'b1'], 'чеки у всех в одном порядке — по дате')
  assert.equal(anna.incoming.length, 1)
  assert.equal(boris.incoming.length, 1, 'повторные слияния ничего не меняют — рассылаем, только когда есть новости')
  assert.deepEqual(names(anna), ['Борис'])
  assert.deepEqual(names(boris), ['Анна'])
})

test('удаление у одного исчезает у всех и не возвращается, когда другой ещё не в курсе', async () => {
  const hub = createHub()
  const anna = createPeer(hub, [{ id: 'a', name: 'Анна' }], [expense('a1', 'a', ['a'])])
  await anna.enter('ABCDEFGH', 'Анна')
  const boris = createPeer(hub)
  await boris.enter('ABCDEFGH', 'Борис')
  assert.deepEqual(ids(boris.local).members, ['a'])

  // Анна удаляет участника (приложение помечает id в надгробиях)
  anna.change({ members: [], expenses: [], tombstones: { members: ['a'], expenses: ['a1'] } })
  await settle()
  assert.deepEqual(ids(boris.local), { members: [], expenses: [] })

  // Борис опоздал: его старый снимок с «Анной» не должен её воскресить у Анны
  boris.change({ members: [{ id: 'a', name: 'Анна' }], expenses: [expense('a1', 'a', ['a'])] })
  await settle()
  assert.deepEqual(ids(anna.local), { members: [], expenses: [] }, 'удалённое не воскресло')
})

test('друзья видят карточки друг друга, а уход из комнаты их убирает', async () => {
  const hub = createHub()
  const anna = createPeer(hub)
  await anna.enter('ABCDEFGH', 'Анна')
  const boris = createPeer(hub)
  await boris.enter('ABCDEFGH', 'Борис')
  assert.deepEqual(names(anna), ['Борис'])

  anna.sync.setPresence({
    ...makePresence({
      name: 'Анна',
      timer: { mode: 'focus', endsAt: Date.now() + 60_000 },
      stats: {},
      dateKey: '2026-12-31',
    }),
  })
  await settle()
  assert.equal(boris.sync.state.friends[0].mode, 'focus', 'карточка обновилась')
  assert.equal(boris.sync.state.friends[0].name, 'Анна')

  await anna.sync.leave()
  await settle()
  assert.equal(anna.sync.state.status, 'idle')
  assert.deepEqual(anna.sync.state.friends, [])
  assert.deepEqual(names(boris), [], 'Борис видит, что Анна вышла')

  // После выхода ничего не рассылаем
  anna.sync.setPresence(makePresence({ name: 'Анна', timer: null, stats: {}, dateKey: '2026-12-31' }))
  anna.sync.setSplit({ members: [], expenses: [], tombstones: createTombstones() })
  await settle()
  assert.deepEqual(names(boris), [])
})

test('две вкладки одного человека — одна карточка, пока открыта хоть одна', async () => {
  const hub = createHub()
  const anna = createPeer(hub)
  await anna.enter('ABCDEFGH', 'Анна')
  const tab1 = createPeer(hub, [], [], { userId: 'boris' })
  await tab1.enter('ABCDEFGH', 'Борис')
  const tab2 = createPeer(hub, [], [], { userId: 'boris' })
  await tab2.enter('ABCDEFGH', 'Борис')
  assert.deepEqual(names(anna), ['Борис'], 'не задваиваем')

  await tab1.sync.leave()
  await settle()
  assert.deepEqual(names(anna), ['Борис'], 'вторая вкладка ещё открыта')

  await tab2.sync.leave()
  await settle()
  assert.deepEqual(names(anna), [])
})

test('не удалось подключиться — понятная ошибка вместо вечного «Подключаемся»', async () => {
  const hub = createHub({ failCodes: ['BBBBBBBB'] })
  const peer = createPeer(hub)
  await peer.sync.join('BBBBBBBB')
  assert.equal(peer.sync.state.status, 'error')
  assert.match(peer.sync.state.notice, /интернет/)
  assert.equal(peer.sync.state.code, 'BBBBBBBB', 'код не теряем — можно повторить')

  const slow = createRoomSync({ connect: () => new Promise(() => {}), connectTimeoutMs: 10 })
  await slow.join('CCCCCCCC')
  assert.equal(slow.state.status, 'error')
  assert.match(slow.state.notice, /слишком много времени/)
})

test('во время подключения можно передумать — поздний ответ игнорируется', async () => {
  let release
  const hub = createHub()
  const slowConnect = (code, handlers) =>
    new Promise((resolve) => {
      release = () => resolve(hub.connect(code, handlers))
    })
  const sync = createRoomSync({ connect: slowConnect })
  const joining = sync.join('DDDDDDDD')
  await settle(5) // подключение уже началось и ждёт своего ответа
  assert.equal(sync.state.status, 'connecting')
  sync.leave()
  release()
  await joining
  await settle()
  assert.equal(sync.state.status, 'idle', 'комната, из которой вышли, не «онлайн»')
})

test('subscribe отдаёт текущее состояние и отписывается', () => {
  const peer = createPeer(createHub())
  const seen = []
  const stop = peer.sync.subscribe((state) => seen.push(state.status))
  assert.deepEqual(seen, ['idle'])
  peer.sync.setPresence(makePresence({ name: 'x', timer: null, stats: {}, dateKey: '2026-12-31' }))
  assert.equal(seen.length, 1, 'без изменений состояния подписчиков не дёргаем')
  stop()
  assert.equal(peer.sync.state.status, 'idle')
})

test('имена действий — фиксированные строки, их знают обе стороны', () => {
  assert.equal(PRESENCE_ACTION, 'presence')
  assert.equal(SPLIT_ACTION, 'split')
})
