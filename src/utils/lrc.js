/*
 * Разбор текста песни: обычный текст или LRC с метками времени [мм:сс.xx].
 * Для LRC возвращаем отсортированные строки с временем — по ним подсвечиваем текущую строку.
 */

const TIME_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g
const META_TAG = /\[[a-z]+:[^\]]*\]/gi
const WORD_TIME_TAG = /<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g

/**
 * @param {string} text
 * @returns {{ synced: boolean, lines: { time: number | null, text: string }[] }}
 */
export function parseLyrics(text) {
  if (!text || !text.trim()) return { synced: false, lines: [] }
  const lines = []
  let synced = false

  for (const raw of text.split(/\r?\n/)) {
    const times = []
    let content = raw.replace(TIME_TAG, (_, minutes, seconds, fraction) => {
      times.push(Number(minutes) * 60 + Number(seconds) + (fraction ? Number(fraction.padEnd(3, '0')) / 1000 : 0))
      return ''
    })
    content = content.replace(META_TAG, '').replace(WORD_TIME_TAG, '').trim()
    if (!content) continue
    if (times.length === 0) {
      lines.push({ time: null, text: content })
      continue
    }
    synced = true
    for (const time of times) lines.push({ time, text: content })
  }

  if (!synced) return { synced: false, lines }
  return { synced: true, lines: lines.filter((line) => line.time !== null).sort((a, b) => a.time - b.time) }
}

/** Индекс строки, которая звучит в данный момент (последняя с временем <= currentTime), или -1 */
export function currentLineIndex(lines, currentTime) {
  let index = -1
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= currentTime) index = i
    else break
  }
  return index
}
