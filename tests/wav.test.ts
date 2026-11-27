import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { encodeWav, frameRange, parseTime } from '../src/audio/wav.ts'

test('valida límites, duración mínima y escritura de tiempos', () => {
  assert.equal(parseTime('01:04.123'), 64.123)
  assert.equal(parseTime('2,5'), 2.5)
  assert.ok(Number.isNaN(parseTime('1:60')))
  assert.deepEqual(frameRange(0.25, 1, 48000, 48000), { first: 12000, last: 48000, duration: 0.75 })
  for (const [start, end] of [[-1, 1], [0.1, 0.1], [0, 2], [NaN, 1], [0, 0.000001]]) {
    assert.throws(() => frameRange(start, end, 48000, 48000))
  }
})

test('genera un RIFF PCM de 16 bits estéreo con muestras intercaladas y fundidos', async () => {
  const samples = [Float32Array.of(1, 1, 1, 1, 1), Float32Array.of(-1, -1, -1, -1, -1)]
  const pcm = { sampleRate: 1000, length: 5, numberOfChannels: 2, getChannelData: (channel: number) => samples[channel] }
  const blob = encodeWav(pcm, 0.001, 0.005, 1, 1)
  const bytes = await blob.arrayBuffer()
  const view = new DataView(bytes)
  assert.equal(blob.type, 'audio/wav')
  assert.equal(new TextDecoder().decode(bytes.slice(0, 4)), 'RIFF')
  assert.equal(new TextDecoder().decode(bytes.slice(8, 12)), 'WAVE')
  assert.equal(view.getUint32(4, true), bytes.byteLength - 8)
  assert.equal(view.getUint16(20, true), 1)
  assert.equal(view.getUint16(22, true), 2)
  assert.equal(view.getUint16(34, true), 16)
  assert.equal(view.getUint32(40, true), 16)
  assert.deepEqual(Array.from({ length: 8 }, (_, index) => view.getInt16(44 + index * 2, true)),
    [0, 0, 32767, -32768, 32767, -32768, 0, 0])
  assert.throws(() => encodeWav(pcm, 0, 0.002, 2, 2), /fundidos/)
})
