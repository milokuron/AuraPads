import { useEffect, useState } from 'react'
import { audio, type PlaybackInstance } from '../audio/engine.ts'
import { formatDockDuration, formatTime } from '../model.ts'

export function PlaybackProgress({ instance }: { instance: PlaybackInstance }) {
  const [elapsed, setElapsed] = useState(() => audio.elapsed(instance))
  useEffect(() => {
    const timer = window.setInterval(() => setElapsed(audio.elapsed(instance)), 80)
    return () => window.clearInterval(timer)
  }, [instance])

  const current = instance.duration < 1
    ? elapsed < 0.01 ? '0 s' : formatDockDuration(elapsed)
    : formatTime(elapsed)
  const total = instance.duration < 1 ? formatDockDuration(instance.duration) : formatTime(instance.duration)
  return <div className="playback-progress">
    <small>{current} / {total}</small>
    <progress aria-label="Progreso de reproducción" value={elapsed} max={instance.duration}/>
  </div>
}
