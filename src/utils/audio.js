/*
 * Звук без внешних файлов: всё синтезируется через Web Audio API.
 * Браузеры разрешают создавать AudioContext только после действия пользователя,
 * поэтому контекст создаётся лениво — в момент клика.
 */

let context = null

function getContext() {
  if (typeof window === 'undefined') return null
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return null
  if (!context) context = new AudioContextClass()
  if (context.state === 'suspended') context.resume().catch(() => {})
  return context
}

/** «Разблокировать» звук — вызывается из обработчика клика. */
export function unlockAudio() {
  try {
    getContext()
  } catch {
    /* звук не критичен */
  }
}

/** Короткий трёхнотный сигнал — по завершении интервала таймера. */
export function playChime() {
  try {
    const ac = getContext()
    if (!ac) return
    const now = ac.currentTime
    ;[523.25, 659.25, 783.99].forEach((frequency, index) => {
      const t = now + index * 0.18
      const osc = ac.createOscillator()
      const gain = ac.createGain()
      osc.type = 'sine'
      osc.frequency.value = frequency
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(0.2, t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7)
      osc.connect(gain)
      gain.connect(ac.destination)
      osc.start(t)
      osc.stop(t + 0.75)
    })
  } catch {
    /* звук не критичен */
  }
}

/* ---------- Фоновый звук ---------- */

let volume = 0.5
let master = null
let active = { nodes: [], timers: [] }

function noiseBuffer(ac, seconds, kind = 'white') {
  const length = Math.floor(ac.sampleRate * seconds)
  const buffer = ac.createBuffer(1, length, ac.sampleRate)
  const data = buffer.getChannelData(0)
  if (kind === 'brown') {
    let last = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      last = (last + 0.02 * white) / 1.02
      data[i] = last * 3.5
    }
  } else {
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  }
  return buffer
}

/** Зацикленный шумовой источник с цепочкой фильтров. Возвращает свой gain-узел и источник. */
function loopNoise(ac, { kind = 'white', gain = 0.2, filters = [] }) {
  const source = ac.createBufferSource()
  source.buffer = noiseBuffer(ac, 4, kind)
  source.loop = true
  let node = source
  for (const [type, frequency] of filters) {
    const filter = ac.createBiquadFilter()
    filter.type = type
    filter.frequency.value = frequency
    node.connect(filter)
    node = filter
  }
  const gainNode = ac.createGain()
  gainNode.gain.value = gain
  node.connect(gainNode)
  source.start()
  return { input: gainNode, nodes: [source] }
}

/** Капля: короткий всплеск шума со случайной высотой тона */
function playDroplet(ac, out, buffer) {
  const src = ac.createBufferSource()
  src.buffer = buffer
  const bandpass = ac.createBiquadFilter()
  bandpass.type = 'bandpass'
  bandpass.frequency.value = 1200 + Math.random() * 3500
  bandpass.Q.value = 6
  const gain = ac.createGain()
  const t = ac.currentTime
  gain.gain.setValueAtTime(0.25 + Math.random() * 0.3, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09)
  src.connect(bandpass)
  bandpass.connect(gain)
  gain.connect(out)
  src.start(t)
  src.stop(t + 0.1)
}

/** Щелчок «виниловой пластинки» */
function playCrackle(ac, out) {
  const length = 2 + Math.floor(Math.random() * 30)
  const buffer = ac.createBuffer(1, length, ac.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length)
  const src = ac.createBufferSource()
  src.buffer = buffer
  const highpass = ac.createBiquadFilter()
  highpass.type = 'highpass'
  highpass.frequency.value = 2000
  const gain = ac.createGain()
  gain.gain.value = 0.05 + Math.random() * 0.1
  src.connect(highpass)
  highpass.connect(gain)
  gain.connect(out)
  src.start()
}

const LOFI_CHORD_SECONDS = 6
const LOFI_CHORDS = [
  [220.0, 261.63, 329.63, 392.0], // Am7
  [174.61, 220.0, 261.63, 349.23], // Fmaj7
  [196.0, 246.94, 293.66, 392.0], // G
  [164.81, 207.65, 246.94, 329.63], // Em7
]

const builders = {
  rain(ac, out) {
    const nodes = []
    const timers = []
    const bed = loopNoise(ac, {
      gain: 0.16,
      filters: [
        ['highpass', 500],
        ['lowpass', 1400],
      ],
    })
    bed.input.connect(out)
    nodes.push(...bed.nodes)

    const droplet = noiseBuffer(ac, 0.08)
    timers.push(
      setInterval(() => {
        if (Math.random() > 0.65) return
        playDroplet(ac, out, droplet)
      }, 160),
    )
    return { nodes, timers }
  },

  white(ac, out) {
    const bed = loopNoise(ac, { gain: 0.09 })
    bed.input.connect(out)
    return { nodes: [...bed.nodes], timers: [] }
  },

  lofi(ac, out) {
    const nodes = []
    const timers = []

    // Тёплый низкочастотный фон
    const hiss = loopNoise(ac, { kind: 'brown', gain: 0.3, filters: [['lowpass', 450]] })
    hiss.input.connect(out)
    nodes.push(...hiss.nodes)

    // Мягкий пэд: аккорды через фильтр, который медленно «дышит»
    const filter = ac.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 800
    filter.Q.value = 0.8
    const pad = ac.createGain()
    pad.gain.value = 0.9
    filter.connect(pad)
    pad.connect(out)

    const lfo = ac.createOscillator()
    lfo.frequency.value = 0.07
    const lfoDepth = ac.createGain()
    lfoDepth.gain.value = 250
    lfo.connect(lfoDepth)
    lfoDepth.connect(filter.frequency)
    lfo.start()
    nodes.push(lfo)

    let step = 0
    const playChord = () => {
      const now = ac.currentTime + 0.05
      for (const frequency of LOFI_CHORDS[step % LOFI_CHORDS.length]) {
        for (const detune of [-7, 7]) {
          const osc = ac.createOscillator()
          osc.type = 'triangle'
          osc.frequency.value = frequency
          osc.detune.value = detune
          const gain = ac.createGain()
          gain.gain.setValueAtTime(0, now)
          gain.gain.linearRampToValueAtTime(0.035, now + 1.5)
          gain.gain.setValueAtTime(0.035, now + LOFI_CHORD_SECONDS - 1.5)
          gain.gain.linearRampToValueAtTime(0, now + LOFI_CHORD_SECONDS + 0.5)
          osc.connect(gain)
          gain.connect(filter)
          osc.start(now)
          osc.stop(now + LOFI_CHORD_SECONDS + 0.6)
        }
      }
      step++
    }
    playChord()
    timers.push(setInterval(playChord, LOFI_CHORD_SECONDS * 1000))

    // Треск винила
    timers.push(
      setInterval(() => {
        if (Math.random() > 0.4) return
        playCrackle(ac, out)
      }, 120),
    )

    return { nodes, timers }
  },
}

/** Запускает фоновый звук ('rain' | 'white' | 'lofi'), заменяя предыдущий. */
export function startAmbient(kind, nextVolume = volume) {
  stopAmbient()
  volume = nextVolume
  let ac = null
  try {
    ac = getContext()
  } catch {
    /* звук не критичен */
  }
  if (!ac || !builders[kind]) return
  try {
    master = ac.createGain()
    master.gain.setValueAtTime(0, ac.currentTime)
    master.gain.linearRampToValueAtTime(volume, ac.currentTime + 1)
    master.connect(ac.destination)
    active = builders[kind](ac, master)
  } catch {
    master = null
  }
}

export function setAmbientVolume(next) {
  volume = next
  if (master && context) master.gain.setTargetAtTime(volume, context.currentTime, 0.05)
}

/** Общая громкость фонового звука (ей же пользуется плеер треков) */
export function getVolume() {
  return volume
}

export function stopAmbient() {
  const { nodes, timers } = active
  active = { nodes: [], timers: [] }
  timers.forEach(clearInterval)
  const currentMaster = master
  master = null
  if (!currentMaster || !context) return
  // Плавно гасим звук, затем останавливаем источники
  currentMaster.gain.cancelScheduledValues(context.currentTime)
  currentMaster.gain.setTargetAtTime(0, context.currentTime, 0.08)
  setTimeout(() => {
    nodes.forEach((node) => {
      try {
        node.stop()
      } catch {
        /* уже остановлен */
      }
    })
    currentMaster.disconnect()
  }, 350)
}
