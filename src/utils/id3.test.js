import assert from 'node:assert/strict'
import test from 'node:test'
import { id3TagLength, parseID3 } from './id3.js'

// ---------- Сборка синтетических тегов ----------

const utf16le = (str) => [...str].flatMap((ch) => [ch.charCodeAt(0) & 0xff, ch.charCodeAt(0) >> 8])
const utf8 = (str) => [...new TextEncoder().encode(str)]
const latin1 = (str) => [...str].map((c) => c.charCodeAt(0))
const syncsafe = (n) => [(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f]
const uint32 = (n) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]

const frameV23 = (id, data) => [...latin1(id), ...uint32(data.length), 0, 0, ...data]
const frameV24 = (id, data, flags = [0, 0]) => [...latin1(id), ...syncsafe(data.length), ...flags, ...data]
const tag = (major, frames, extra = []) => {
  const body = [...frames.flat(), ...extra]
  return new Uint8Array([...latin1('ID3'), major, 0, 0, ...syncsafe(body.length), ...body]).buffer
}

// "Тест" в Windows-1251
const CP1251_TEST = [0xd2, 0xe5, 0xf1, 0xf2]
const IMAGE_BYTES = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]
const BOM_LE = [0xff, 0xfe]

test('ID3v2.3: название (UTF-16), исполнитель (Windows-1251), обложка и текст', () => {
  const buffer = tag(3, [
    frameV23('TIT2', [1, ...BOM_LE, ...utf16le('Песня'), 0, 0]),
    frameV23('TPE1', [0, ...CP1251_TEST]),
    frameV23('APIC', [0, ...latin1('image/jpeg'), 0, 3, 0, ...IMAGE_BYTES]),
    frameV23('USLT', [3, ...latin1('rus'), 0, ...utf8('[00:01.00] Привет\n[00:02.00] Мир')]),
  ])
  const result = parseID3(buffer)
  assert.equal(result.title, 'Песня')
  assert.equal(result.artist, 'Тест')
  assert.equal(result.lyrics, '[00:01.00] Привет\n[00:02.00] Мир')
  assert.ok(result.picture instanceof Blob)
  assert.equal(result.picture.type, 'image/jpeg')
  assert.equal(result.picture.size, IMAGE_BYTES.length)
})

test('ID3v2.4: размеры syncsafe, UTF-8 и текст из TXXX', () => {
  const txxx = [3, ...utf8('UNSYNCED LYRICS'), 0, ...utf8('Строка текста')]
  const buffer = tag(4, [frameV24('TIT2', [3, ...utf8('Название')]), frameV24('TXXX', txxx)])
  const result = parseID3(buffer)
  assert.equal(result.title, 'Название')
  assert.equal(result.lyrics, 'Строка текста')
})

test('ID3v2.4: индикатор длины данных пропускается', () => {
  const data = [3, ...utf8('С длиной')]
  const frame = [...latin1('TIT2'), ...syncsafe(data.length + 4), 0, 1, ...syncsafe(data.length), ...data]
  const buffer = tag(4, [frame])
  assert.equal(parseID3(buffer).title, 'С длиной')
})

test('encoding 0 с байтами UTF-8 читается как UTF-8', () => {
  const buffer = tag(3, [frameV23('TPE1', [0, ...utf8('Бacious')])])
  assert.equal(parseID3(buffer).artist, 'Бacious')
})

test('обложка с описанием в UTF-16 и padding из нулей в конце тега', () => {
  const apic = [1, ...latin1('image/png'), 0, 3, ...BOM_LE, ...utf16le('Обложка'), 0, 0, ...IMAGE_BYTES]
  const buffer = tag(
    3,
    [frameV23('APIC', apic), frameV23('TIT2', [3, ...utf8('С обложкой')])],
    [0, 0, 0, 0, 0, 0, 0, 0],
  )
  const result = parseID3(buffer)
  assert.equal(result.title, 'С обложкой')
  assert.equal(result.picture.size, IMAGE_BYTES.length)
  assert.equal(result.picture.type, 'image/png')
})

test('unsynchronisation: FF 00 00 внутри фрейма превращается в FF 00', () => {
  // UTF-16LE: BOM, "A", "ÿ" (FF 00 — после него писалка вставила лишний ноль), "B"
  const dirty = [1, 0xff, 0xfe, 0x41, 0x00, 0xff, 0x00, 0x00, 0x42, 0x00]
  const buffer = tag(4, [frameV24('TIT2', dirty, [0, 2])])
  assert.equal(parseID3(buffer).title, 'AÿB')
})

test('ID3v1 в конце буфера, если ID3v2 нет', () => {
  const v1 = new Uint8Array(128)
  v1.set(latin1('TAG'), 0)
  v1.set(CP1251_TEST, 3)
  v1.set(latin1('Artist'), 33)
  const result = parseID3(v1.buffer)
  assert.equal(result.title, 'Тест')
  assert.equal(result.artist, 'Artist')
})

test('мусор и пустой буфер не ломают разбор', () => {
  assert.deepEqual(parseID3(new Uint8Array([1, 2, 3]).buffer), {})
  assert.deepEqual(parseID3(new Uint8Array(0).buffer), {})
  assert.deepEqual(parseID3(new Uint8Array(200).fill(7).buffer), {})
})

test('id3TagLength считает длину тега', () => {
  const buffer = tag(3, [frameV23('TIT2', [3, ...utf8('abc')])])
  assert.equal(id3TagLength(new Uint8Array(buffer.slice(0, 10))), buffer.byteLength)
  assert.equal(id3TagLength(new Uint8Array(10)), 0)
})
