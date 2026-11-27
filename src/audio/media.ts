import { AudioBufferSink, BlobSource, Input, MATROSKA, MP4, QTFF, WEBM } from 'mediabunny'

// A los PCM de un video hay que sumar la memoria del archivo y del decodificador.
const MAX_PCM = 384 * 1024 ** 2

export async function decodeMediaAudio(blob: Blob, context: BaseAudioContext) {
  const input = new Input({ source: new BlobSource(blob), formats: [MP4, QTFF, WEBM, MATROSKA] })
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track || !await track.canDecode()) throw new Error('El navegador no admite la pista de audio.')
    const end = await track.computeDuration()
    const sink = new AudioBufferSink(track)
    let pcm: AudioBuffer | undefined
    let origin = 0
    for await (const { timestamp, buffer } of sink.buffers()) {
      if (!pcm) {
        origin = timestamp
        const length = Math.max(buffer.length, Math.ceil((end - origin) * buffer.sampleRate))
        if (!Number.isSafeInteger(length) || length * buffer.numberOfChannels * 4 > MAX_PCM) {
          throw new RangeError('El audio del video es demasiado extenso para procesarlo en memoria.')
        }
        pcm = context.createBuffer(buffer.numberOfChannels, length, buffer.sampleRate)
      }
      if (buffer.sampleRate !== pcm.sampleRate || buffer.numberOfChannels !== pcm.numberOfChannels) {
        throw new Error('El formato de la pista cambia durante el video.')
      }
      const start = Math.max(0, Math.round((timestamp - origin) * pcm.sampleRate))
      const count = Math.min(buffer.length, pcm.length - start)
      if (count <= 0) continue
      for (let channel = 0; channel < pcm.numberOfChannels; channel++) {
        pcm.getChannelData(channel).set(buffer.getChannelData(channel).subarray(0, count), start)
      }
    }
    if (!pcm) throw new Error('El archivo no contiene audio reproducible.')
    return pcm
  } finally {
    input.dispose()
  }
}
