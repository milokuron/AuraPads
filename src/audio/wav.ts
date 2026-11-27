export interface PCM {
  length: number
  sampleRate: number
  numberOfChannels: number
  getChannelData(channel: number): Float32Array
}

export function parseTime(input: string) {
  const value = input.trim().replace(',', '.')
  if (/^\d+(\.\d{1,3})?$/.test(value)) return Number(value)
  const parts = /^(\d+):([0-5]?\d)(\.\d{1,3})?$/.exec(value)
  return parts ? Number(parts[1]) * 60 + Number(parts[2] + (parts[3] ?? '')) : NaN
}

export function frameRange(start: number, end: number, length: number, rate: number) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > length / rate + 0.0005) {
    throw new Error('El inicio y el fin deben estar dentro del audio y definir una duración positiva.')
  }
  const first = Math.round(start * rate)
  const last = Math.min(length, Math.round(end * rate))
  if (first >= last) throw new Error('El fragmento es demasiado corto.')
  return { first, last, duration: (last - first) / rate }
}

export function fadeFrames(fadeIn: number, fadeOut: number, duration: number) {
  if (!Number.isFinite(fadeIn) || !Number.isFinite(fadeOut) || fadeIn < 0 || fadeOut < 0
      || fadeIn + fadeOut > duration * 1000 + 0.5) {
    throw new Error('Los fundidos deben ser positivos y caber dentro del fragmento.')
  }
}

export function encodeWav(pcm: PCM, start = 0, end = pcm.length / pcm.sampleRate, fadeIn = 0, fadeOut = 0) {
  const { sampleRate, numberOfChannels, length } = pcm
  const { first, last, duration } = frameRange(start, end, length, sampleRate)
  fadeFrames(fadeIn, fadeOut, duration)
  const size = (last - first) * numberOfChannels * 2
  if (size > 0xffffffff - 36) throw new Error('El audio excede el tamaño permitido por WAV.')
  const view = new DataView(new ArrayBuffer(size + 44))
  const writeId = (offset: number, id: string) => {
    for (let index = 0; index < id.length; index++) view.setUint8(offset + index, id.charCodeAt(index))
  }
  writeId(0, 'RIFF')
  view.setUint32(4, size + 36, true)
  writeId(8, 'WAVE')
  writeId(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, numberOfChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * numberOfChannels * 2, true)
  view.setUint16(32, numberOfChannels * 2, true)
  view.setUint16(34, 16, true)
  writeId(36, 'data')
  view.setUint32(40, size, true)
  const channels = Array.from({ length: numberOfChannels }, (_, channel) => pcm.getChannelData(channel))
  const inFrames = (fadeIn / 1000) * sampleRate
  const outFrames = (fadeOut / 1000) * sampleRate
  let offset = 44
  for (let frame = first; frame < last; frame++) {
    const gain = Math.min(1, inFrames ? (frame - first) / inFrames : 1,
      outFrames ? (last - frame - 1) / outFrames : 1)
    for (const channel of channels) {
      const sample = Math.max(-1, Math.min(1, channel[frame] * gain))
      view.setInt16(offset, Math.round(sample * (sample < 0 ? 32768 : 32767)), true)
      offset += 2
    }
  }
  return new Blob([view.buffer], { type: 'audio/wav' })
}
