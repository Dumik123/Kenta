/*
 * Настоящий транспорт для комнаты — Trystero. Браузеры знакомятся через публичные Nostr-реланы,
 * а дальше общаются напрямую (WebRTC), и данные между ними зашифрованы.
 * Модуль тяжёлый, поэтому грузим его лениво — только когда человек входит в комнату.
 */
import { APP_ID, describeRoomError, roomName } from './friends'
import { PRESENCE_ACTION, SPLIT_ACTION } from './roomSync'

/**
 * @param {string} code — код комнаты
 * @param {object} handlers — onPeerJoin(peerId, userId), onPeerLeave(peerId), onMessage(action, data, context), onError(message)
 * @returns {Promise<object>} транспорт для движка синхронизации
 */
export async function connectTrystero(code, { onPeerJoin, onPeerLeave, onMessage, onError }) {
  const { joinRoom } = await import('trystero')
  // Код — это и пароль: без него даже перехваченные знакомства не расшифровать
  const room = joinRoom({ appId: APP_ID, password: code }, roomName(code))
  const actions = {
    [PRESENCE_ACTION]: room.makeAction(PRESENCE_ACTION),
    [SPLIT_ACTION]: room.makeAction(SPLIT_ACTION),
  }
  for (const [action, channel] of Object.entries(actions)) {
    channel.onMessage((data, context) => onMessage(action, data, context))
  }
  const unsubscribe = [
    room.onPeerJoin(({ peerId }) => onPeerJoin(peerId, room.getPeers()[peerId]?.userId)),
    room.onPeerLeave(({ peerId }) => onPeerLeave(peerId)),
    room.onError((error) => onError(describeRoomError(error))),
  ]

  return {
    ready: room.ready,
    send: (action, data, target) => actions[action].send(data, target ? { target } : undefined),
    leave: async () => {
      unsubscribe.forEach((off) => off())
      await room.leave()
    },
  }
}
