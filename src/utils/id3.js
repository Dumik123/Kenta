/*
 * Минимальный читатель тегов ID3v2 (и запасной ID3v1): название, исполнитель,
 * обложка и текст песни — чтобы загруженный файл сам заполнял карточку трека.
 */

const syncsafe = (b, i) =>
  ((b[i] & 0x7f) << 21) | ((b[i + 1] & 0x7f) << 14) | ((b[i + 2] & 0x7f) << 7) | (b[i + 3] & 0x7f)

const uint32 = (b, i) => (((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3]) >>> 0

const isWide = (encoding) => encoding === 1 || encoding === 2
const latin1 = (bytes) => String.fromCharCode(...bytes)

const stripNulls = (text) => text.replace(/\0+$/, '')

function decodeText(bytes, encoding) {
  if (!bytes || bytes.length === 0) return ''
  try {
    if (encoding === 0) {
      // Формально это Latin-1, но в русских файлах здесь почти всегда Windows-1251, а иногда — UTF-8
      try {
        return stripNulls(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
      } catch {
        return stripNulls(new TextDecoder('windows-1251').decode(bytes))
      }
    }
    if (encoding === 1) {
      // UTF-16 с BOM
      if (bytes[0] === 0xff && bytes[1] === 0xfe)
        return stripNulls(new TextDecoder('utf-16le').decode(bytes.subarray(2)))
      if (bytes[0] === 0xfe && bytes[1] === 0xff)
        return stripNulls(new TextDecoder('utf-16be').decode(bytes.subarray(2)))
      return stripNulls(new TextDecoder('utf-16le').decode(bytes))
    }
    if (encoding === 2) return stripNulls(new TextDecoder('utf-16be').decode(bytes))
    return stripNulls(new TextDecoder('utf-8').decode(bytes))
  } catch {
    return ''
  }
}

/** Индекс завершающего нуля (для UTF-16 — пары нулей) */
function findTerminator(bytes, start, encoding) {
  if (!isWide(encoding)) {
    const index = bytes.indexOf(0, start)
    return index === -1 ? bytes.length : index
  }
  for (let i = start; i + 1 < bytes.length; i += 2) {
    if (bytes[i] === 0 && bytes[i + 1] === 0) return i
  }
  return bytes.length
}

const afterTerminator = (endIndex, encoding) => endIndex + (isWide(encoding) ? 2 : 1)

/** Убирает unsynchronisation: последовательность FF 00 превращается в FF */
function removeUnsynchronisation(bytes) {
  const out = new Uint8Array(bytes.length)
  let length = 0
  for (let i = 0; i < bytes.length; i++) {
    out[length++] = bytes[i]
    if (bytes[i] === 0xff && bytes[i + 1] === 0x00) i++
  }
  return out.subarray(0, length)
}

function readPicture(data, isV22) {
  if (data.length < 4) return null
  const encoding = data[0]
  let offset = 1
  let mime
  if (isV22) {
    const format = latin1(data.subarray(1, 4)).toLowerCase()
    mime = `image/${format === 'jpg' ? 'jpeg' : format}`
    offset = 4
  } else {
    const end = data.indexOf(0, offset)
    if (end === -1) return null
    mime = latin1(data.subarray(offset, end)).toLowerCase()
    offset = end + 1
  }
  offset += 1 // тип картинки (обложка, логотип и т. д.)
  offset = afterTerminator(findTerminator(data, offset, encoding), encoding) // описание
  const imageData = data.subarray(offset)
  if (imageData.length === 0) return null
  return new Blob([imageData], { type: mime || 'image/jpeg' })
}

function readLyrics(data) {
  if (data.length < 5) return ''
  const encoding = data[0]
  // пропускаем encoding + 3-байтный код языка, затем — описание
  const start = afterTerminator(findTerminator(data, 4, encoding), encoding)
  return decodeText(data.subarray(start), encoding)
}

function readTxxx(data) {
  if (data.length < 2) return null
  const encoding = data[0]
  const descriptionEnd = findTerminator(data, 1, encoding)
  return {
    description: decodeText(data.subarray(1, descriptionEnd), encoding),
    value: decodeText(data.subarray(afterTerminator(descriptionEnd, encoding)), encoding),
  }
}

function readFrame(id, data, isV22, result) {
  switch (id) {
    case 'TIT2':
      result.title ??= decodeText(data.subarray(1), data[0])
      break
    case 'TPE1':
      result.artist ??= decodeText(data.subarray(1), data[0])
      break
    case 'TALB':
      result.album ??= decodeText(data.subarray(1), data[0])
      break
    case 'USLT':
      result.lyrics ??= readLyrics(data)
      break
    case 'TXXX': {
      // Некоторые редакторы пишут текст песни в TXXX с описанием LYRICS / UNSYNCED LYRICS
      const field = readTxxx(data)
      if (field && /^(unsynced\s*)?lyrics$/i.test(field.description)) result.lyrics ??= field.value
      break
    }
    case 'APIC':
      result.picture ??= readPicture(data, isV22)
      break
    default:
      break
  }
}

function parseID3v1(bytes) {
  if (bytes.length < 128) return {}
  const tag = bytes.subarray(bytes.length - 128)
  if (tag[0] !== 0x54 || tag[1] !== 0x41 || tag[2] !== 0x47) return {}
  const trim = (start, end) => {
    const chunk = tag.subarray(start, end)
    let length = chunk.length
    while (length > 0 && chunk[length - 1] === 0) length--
    return decodeText(chunk.subarray(0, length), 0)
  }
  return { title: trim(3, 33), artist: trim(33, 63), album: trim(63, 93) }
}

const V22_IDS = { TT2: 'TIT2', TP1: 'TPE1', TAL: 'TALB', ULT: 'USLT', PIC: 'APIC' }

/**
 * Разбирает тег ID3 из начала буфера.
 * @param {ArrayBuffer} buffer
 * @returns {{ title?: string, artist?: string, album?: string, lyrics?: string, picture?: Blob }}
 */
export function parseID3(buffer) {
  const bytes = new Uint8Array(buffer)
  if (bytes.length < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return parseID3v1(bytes)

  const major = bytes[3]
  const flags = bytes[5]
  const tagSize = syncsafe(bytes, 6)
  const tagEnd = Math.min(10 + tagSize, bytes.length)
  const idLength = major === 2 ? 3 : 4
  const headerLength = major === 2 ? 6 : 10
  const result = {}
  let offset = 10

  if (flags & 0x40) {
    // расширенный заголовок
    const size = major === 4 ? syncsafe(bytes, 10) : uint32(bytes, 10)
    offset += major === 4 ? size : size + 4
  }

  while (offset + headerLength <= tagEnd && bytes[offset] !== 0) {
    let id = latin1(bytes.subarray(offset, offset + idLength))
    const size =
      major === 4
        ? syncsafe(bytes, offset + 4)
        : major === 3
          ? uint32(bytes, offset + 4)
          : (bytes[offset + 3] << 16) | (bytes[offset + 4] << 8) | bytes[offset + 5]
    const frameFlags = major === 2 ? 0 : (bytes[offset + 8] << 8) | bytes[offset + 9]
    offset += headerLength
    if (size <= 0 || offset + size > tagEnd) break
    let data = bytes.subarray(offset, offset + size)
    offset += size

    if (flags & 0x80 || frameFlags & 0x02) data = removeUnsynchronisation(data)
    if (major === 4 && frameFlags & 0x01) data = data.subarray(4) // индикатор длины данных

    readFrame(V22_IDS[id] ?? id, data, major === 2, result)
  }

  if (!result.title || !result.artist) {
    const v1 = parseID3v1(bytes)
    result.title ??= v1.title
    result.artist ??= v1.artist
  }
  return result
}

/** Длина тега ID3v2 в начале файла (заголовок + данные) либо 0 */
export function id3TagLength(firstBytes) {
  if (firstBytes.length < 10 || firstBytes[0] !== 0x49 || firstBytes[1] !== 0x44 || firstBytes[2] !== 0x33) return 0
  return 10 + syncsafe(firstBytes, 6)
}

/** Читает теги из локального файла, не загружая его целиком */
export async function readTagsFromFile(file) {
  const head = new Uint8Array(await file.slice(0, 10).arrayBuffer())
  const tagLength = id3TagLength(head)
  if (!tagLength) {
    if (file.size < 128) return {}
    return parseID3(await file.slice(file.size - 128).arrayBuffer())
  }
  return parseID3(await file.slice(0, Math.min(tagLength, file.size)).arrayBuffer())
}

const MAX_REMOTE_TAG_BYTES = 5 * 1024 * 1024

/**
 * Пробует прочитать теги из файла по ссылке (нужен CORS на сервере).
 * При любой ошибке тихо возвращает пустой объект.
 */
export async function readTagsFromUrl(url) {
  const headResponse = await fetch(url, { headers: { Range: 'bytes=0-9' } })
  const head = new Uint8Array(await headResponse.arrayBuffer())
  const tagLength = id3TagLength(head)
  if (!tagLength) return {}
  const bodyResponse = await fetch(url, {
    headers: { Range: `bytes=0-${Math.min(tagLength, MAX_REMOTE_TAG_BYTES) - 1}` },
  })
  if (!bodyResponse.ok && bodyResponse.status !== 206) return {}
  return parseID3(await bodyResponse.arrayBuffer())
}
