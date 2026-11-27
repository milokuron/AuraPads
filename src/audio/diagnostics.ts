export type PlaybackInput = { source: 'keyboard' | 'mouse' | 'touch' | 'pen' | 'unknown'; timestamp: number }
export type PlaybackOutcome = 'scheduled' | 'cancelled' | 'repeat-stop' | 'error'

export interface PlaybackSample {
  source: PlaybackInput['source']
  first: boolean
  aurora: 'active' | 'paused' | 'absent'
  requestAt: number
  inputMs?: number
  graphMs?: number
  prepareMs?: number
  scheduleMs?: number
  baseLatencyMs?: number
  outputLatencyMs?: number
  totalMs?: number
  outcome?: PlaybackOutcome
  error?: string
}

const limit = 4096
let session: { startedAt: number; count: number; cursor: number; samples: PlaybackSample[]; outcomes: Record<PlaybackOutcome, number> } | undefined
let enabled = false
let appReady: number | undefined
let libraryReady: number | undefined

export function playbackInput(event: MouseEvent | KeyboardEvent): PlaybackInput | undefined {
  if (!enabled) return
  const pointer = 'pointerType' in event ? event.pointerType : undefined
  const touch = (event as MouseEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } }).sourceCapabilities?.firesTouchEvents
  const source = touch || pointer === 'touch' ? 'touch' : pointer === 'pen' ? 'pen'
    : event.type === 'keydown' || event.detail === 0 ? 'keyboard' : 'mouse'
  return { source, timestamp: event.timeStamp }
}

export function enableDiagnostics() {
  enabled = true
}

export function markReady(stage: 'app' | 'library') {
  if (!enabled) return
  if (stage === 'app') appReady ??= performance.now()
  else libraryReady ??= performance.now()
}

export function beginPlayback(input: PlaybackInput | undefined) {
  const active = enabled && session
  if (!active) return
  const requestAt = performance.now()
  const paused = document.querySelector('.nova-sky')?.getAttribute('data-paused')
  const sample: PlaybackSample = {
    source: input?.source ?? 'unknown', first: active.count++ === 0, requestAt,
    aurora: paused === 'true' ? 'paused' : paused === 'false' ? 'active' : 'absent',
    inputMs: input && input.timestamp > 0 && input.timestamp <= requestAt ? requestAt - input.timestamp : undefined,
  }
  return {
    sample,
    finish(outcome: PlaybackOutcome, error?: unknown) {
      sample.totalMs = performance.now() - requestAt
      sample.outcome = outcome
      if (error) sample.error = error instanceof Error ? error.name : 'UnknownError'
      active.outcomes[outcome]++
      active.samples[active.cursor] = sample
      active.cursor = (active.cursor + 1) % limit
    },
  }
}

export const diagnostics = {
  start() {
    session = { startedAt: performance.now(), count: 0, cursor: 0, samples: [], outcomes: { scheduled: 0, cancelled: 0, 'repeat-stop': 0, error: 0 } }
    enabled = true
  },
  stop() { enabled = false },
  report() {
    const active = session
    const samples = active && (active.samples.length < limit ? active.samples
      : [...active.samples.slice(active.cursor), ...active.samples.slice(0, active.cursor)])
    return { enabled, appReady, libraryReady, uptimeMs: performance.now(),
      requests: active?.count ?? 0, outcomes: active ? { ...active.outcomes } : undefined,
      samples: samples?.map(sample => ({ ...sample })) ?? [], truncated: (active?.count ?? 0) > limit }
  },
}
