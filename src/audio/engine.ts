import { fileFor } from '../db.ts'
import { defaults, type Preferences, type Sound } from '../model.ts'
import { beginPlayback, type PlaybackInput } from './diagnostics.ts'

interface Voice {
  source: AudioBufferSourceNode
  gain: GainNode
  finish: () => void
  playback?: PlaybackInstance
}

export interface PlaybackInstance {
  key: number
  soundId: string
  startedAt: number
  duration: number
}

class AudioEngine {
  private context?: AudioContext
  private master?: GainNode
  private limiter?: DynamicsCompressorNode
  private meters: AnalyserNode[] = []
  private readonly meterSamples = new Float32Array(4096)
  private settings = defaults
  private masterVolume = defaults.volume
  private masterTarget = defaults.volume
  private muted = false
  private cache = new Map<string, AudioBuffer>()
  private decoding = new Map<string, Promise<AudioBuffer>>()
  private voices = new Map<string, Set<Voice>>()
  private pending = new Map<string, Set<symbol>>()
  private listeners = new Set<() => void>()
  private active: ReadonlySet<string> = new Set()
  private playback: { count: number; instance?: PlaybackInstance } = { count: 0 }
  private sequence = 0
  private preview?: Voice

  private graph() {
    if (this.context) return this.context
    this.context = new AudioContext()
    this.master = this.context.createGain()
    this.limiter = this.context.createDynamicsCompressor()
    this.limiter.threshold.value = -10
    this.limiter.knee.value = 10
    this.limiter.ratio.value = 12
    this.limiter.attack.value = 0.002
    this.limiter.release.value = 0.12
    this.masterTarget = this.muted ? 0 : this.masterVolume
    this.master.gain.value = this.masterTarget
    this.master.connect(this.limiter).connect(this.context.destination)
    const stereo = this.context.createChannelSplitter(2)
    this.limiter.connect(stereo)
    const context = this.context
    this.meters = [0, 1].map(channel => {
      const meter = context.createAnalyser()
      meter.fftSize = this.meterSamples.length
      stereo.connect(meter, channel)
      return meter
    })
    return this.context
  }

  peakDb() {
    if (!this.playback.count && !this.preview) return -60
    let peak = 0
    for (const meter of this.meters) {
      meter.getFloatTimeDomainData(this.meterSamples)
      for (const sample of this.meterSamples) peak = Math.max(peak, Math.abs(sample))
    }
    return Math.max(-60, Math.min(0, 20 * Math.log10(peak)))
  }

  configure(settings: Preferences) {
    this.settings = settings
  }

  setMasterVolume(volume: number) {
    this.masterVolume = volume
    this.applyMasterVolume()
  }

  setMuted(muted: boolean) {
    this.muted = muted
    this.applyMasterVolume()
  }

  private applyMasterVolume() {
    const target = this.muted ? 0 : this.masterVolume
    if (!this.context || !this.master || target === this.masterTarget) return
    const now = this.context.currentTime
    const gain = this.master.gain
    if (typeof gain.cancelAndHoldAtTime === 'function') {
      gain.cancelAndHoldAtTime(now)
      gain.linearRampToValueAtTime(target, now + 0.012)
    } else {
      gain.cancelScheduledValues(now)
      gain.setTargetAtTime(target, now, 0.004)
      gain.setValueAtTime(target, now + 0.032)
    }
    this.masterTarget = target
  }

  async decode(blob: Blob) {
    const context = this.graph()
    const bytes = await blob.arrayBuffer()
    try {
      return await context.decodeAudioData(bytes)
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== 'EncodingError' || !('AudioDecoder' in globalThis)) throw error
      const { decodeMediaAudio } = await import('./media.ts')
      return decodeMediaAudio(blob, context)
    }
  }

  async buffer(id: string): Promise<AudioBuffer> {
    const cached = this.cache.get(id)
    if (cached) {
      this.cache.delete(id)
      this.cache.set(id, cached)
      return cached
    }
    const existing = this.decoding.get(id)
    if (existing) return existing
    const task = fileFor(id).then(blob => this.decode(blob))
    this.decoding.set(id, task)
    try {
      const decoded = await task
      if (this.decoding.get(id) === task && this.byteSize(decoded) <= 48 * 1024 ** 2) {
        this.cache.set(id, decoded)
        let total = [...this.cache.values()].reduce((size, item) => size + this.byteSize(item), 0)
        for (const [key, value] of this.cache) {
          if (total <= 48 * 1024 ** 2 && this.cache.size <= 12) break
          this.cache.delete(key)
          total -= this.byteSize(value)
        }
      }
      return decoded
    } finally {
      if (this.decoding.get(id) === task) this.decoding.delete(id)
    }
  }

  private byteSize(buffer: AudioBuffer) {
    return buffer.length * buffer.numberOfChannels * 4
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  snapshot = () => this.active
  hasPlayback(id?: string) {
    if (id === undefined) return this.voices.size > 0 || this.pending.size > 0
    return this.voices.has(id) || this.pending.has(id)
  }

  playbackSnapshot = () => this.playback
  previewSnapshot = () => Boolean(this.preview)
  diagnosticState = () => ({
    context: this.context?.state ?? 'uninitialized', active: this.playback.count, preview: Boolean(this.preview),
    pending: [...this.pending.values()].reduce((count, requests) => count + requests.size, 0),
    decoding: this.decoding.size, buffers: this.cache.size,
    bufferBytes: [...this.cache.values()].reduce((size, buffer) => size + this.byteSize(buffer), 0),
  })
  elapsed(instance: PlaybackInstance) {
    return Math.max(0, Math.min(instance.duration, (this.context?.currentTime ?? 0) - instance.startedAt))
  }

  private publish() {
    this.active = new Set(this.voices.keys())
    let count = 0
    let instance: PlaybackInstance | undefined
    for (const voices of this.voices.values()) {
      count += voices.size
      if (count === 1) instance = voices.values().next().value?.playback
    }
    this.playback = { count, instance: count === 1 ? instance : undefined }
    this.listeners.forEach(listener => listener())
  }

  private voice(buffer: AudioBuffer, volume: number, end: () => void) {
    const context = this.graph()
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = buffer
    gain.gain.value = volume
    source.connect(gain).connect(this.master!)
    const voice: Voice = { source, gain, finish: () => {
      source.onended = null
      source.disconnect()
      gain.disconnect()
      end()
    } }
    source.onended = voice.finish
    return voice
  }

  async play(sound: Sound, started: () => void, input?: PlaybackInput) {
    const diagnostic = beginPlayback(input)
    const same = this.hasPlayback(sound.id)
    if (same && this.settings.repeat === 'stop') {
      this.stop(sound.id)
      diagnostic?.finish('repeat-stop')
      return
    }
    if (this.settings.mode === 'exclusive') {
      for (const id of new Set([...this.voices.keys(), ...this.pending.keys()])) {
        if (id !== sound.id || this.settings.repeat !== 'layer') this.stop(id)
      }
      this.stopPreview()
    } else if (same && this.settings.repeat === 'restart') this.stop(sound.id)
    const token = Symbol()
    const requests = this.pending.get(sound.id) ?? new Set()
    requests.add(token)
    this.pending.set(sound.id, requests)
    try {
      const context = this.graph()
      const timing = diagnostic?.sample
      const preparationStart = timing ? performance.now() : 0
      if (timing) timing.graphMs = preparationStart - timing.requestAt
      const [, buffer] = await Promise.all([context.state === 'running' ? undefined : context.resume(), this.buffer(sound.id)])
      if (!this.pending.get(sound.id)?.has(token)) {
        diagnostic?.finish('cancelled')
        return
      }
      const scheduleStart = timing ? performance.now() : 0
      if (timing) timing.prepareMs = scheduleStart - preparationStart
      const instances = this.voices.get(sound.id) ?? new Set<Voice>()
      const voice = this.voice(buffer, sound.volume, () => {
        instances.delete(voice)
        if (!instances.size && this.voices.get(sound.id) === instances) this.voices.delete(sound.id)
        this.publish()
      })
      const start = context.currentTime
      const ramp = Math.min(this.settings.fadeMs / 1000, buffer.duration / 2)
      if (ramp) {
        voice.gain.gain.setValueAtTime(0, start)
        voice.gain.gain.linearRampToValueAtTime(sound.volume, start + ramp)
        voice.gain.gain.setValueAtTime(sound.volume, start + buffer.duration - ramp)
        voice.gain.gain.linearRampToValueAtTime(0, start + buffer.duration)
      }
      try {
        voice.source.start(start)
      } catch (error) {
        voice.finish()
        throw error
      }
      if (timing) {
        timing.scheduleMs = performance.now() - scheduleStart
        timing.baseLatencyMs = Number.isFinite(context.baseLatency) ? context.baseLatency * 1000 : undefined
        timing.outputLatencyMs = Number.isFinite(context.outputLatency) ? context.outputLatency * 1000 : undefined
      }
      diagnostic?.finish('scheduled')
      voice.playback = { key: ++this.sequence, soundId: sound.id, startedAt: start, duration: buffer.duration }
      instances.add(voice)
      this.voices.set(sound.id, instances)
      this.publish()
    } catch (error) {
      if (!this.pending.get(sound.id)?.has(token)) {
        diagnostic?.finish('cancelled')
        return
      }
      diagnostic?.finish('error', error)
      throw error
    } finally {
      requests.delete(token)
      if (!requests.size && this.pending.get(sound.id) === requests) this.pending.delete(sound.id)
    }
    started()
  }

  stop(id: string) {
    this.pending.delete(id)
    for (const voice of this.voices.get(id) ?? []) {
      voice.source.stop()
      voice.finish()
    }
  }

  stopAll() {
    this.pending.clear()
    for (const id of this.voices.keys()) this.stop(id)
    this.stopPreview()
  }

  forget(id: string) {
    this.stop(id)
    this.cache.delete(id)
    this.decoding.delete(id)
  }

  private previewVersion = 0

  async playPreview(buffer: AudioBuffer, start: number, end: number, loop: boolean, ended: () => void) {
    this.stopPreview()
    const request = this.previewVersion
    const context = this.graph()
    await context.resume()
    if (request !== this.previewVersion) return
    const voice = this.voice(buffer, 1, () => {
      this.preview = undefined
      this.publish()
      ended()
    })
    voice.source.loop = loop
    voice.source.loopStart = start
    voice.source.loopEnd = end
    const time = context.currentTime
    this.preview = voice
    try {
      if (loop) voice.source.start(time, start)
      else voice.source.start(time, start, end - start)
    } catch (error) {
      voice.finish()
      throw error
    }
    this.publish()
    return () => {
      const elapsed = context.currentTime - time
      return loop ? start + elapsed % (end - start) : Math.min(end, start + elapsed)
    }
  }

  stopPreview() {
    this.previewVersion++
    if (!this.preview) return
    this.preview.source.stop()
    this.preview.finish()
  }
}

export const audio = new AudioEngine()
