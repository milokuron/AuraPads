import { useEffect, useState, useSyncExternalStore } from 'react'
import { Activity, Keyboard, Square } from 'lucide-react'
import { Button } from '@astryxdesign/core/Button'
import { Kbd } from '@astryxdesign/core/Kbd'
import { audio } from '../audio/engine.ts'
import type { Sound } from '../model.ts'
import { PlaybackProgress } from './PlaybackProgress.tsx'
import { MasterVolume } from './MasterVolume.tsx'

function SignalMeter({ running }: { running: boolean }) {
  const [peak, setPeak] = useState(-60)
  useEffect(() => {
    if (!running) {
      setPeak(-60)
      return
    }
    const timer = window.setInterval(() => setPeak(Math.round(audio.peakDb())), 72)
    return () => window.clearInterval(timer)
  }, [running])

  const level = running ? peak : -60
  return <div className="nova-signal" data-running={running}>
    <meter aria-label="Pico de salida" min={-60} max={0} low={-42} high={-6} optimum={-15} value={level}/>
    <span aria-hidden="true">{level === -60 ? '−∞' : level} dBFS</span>
  </div>
}

export function Player({ savedVolume, sounds, preview, keyboard, saveVolume, stop }: {
  savedVolume: number; sounds: Sound[]; preview?: string; keyboard?: string; saveVolume: (value: number) => Promise<boolean>; stop: () => void
}) {
  const { count, instance } = useSyncExternalStore(audio.subscribe, audio.playbackSnapshot)
  const playing = useSyncExternalStore(audio.subscribe, audio.snapshot)
  const names = sounds.filter(sound => playing.has(sound.id)).map(sound => sound.name)
  const name = preview ?? (names.length ? names.join(' + ') : count ? 'Sonido activo' : 'En espera')
  return <footer className="player nova-player" aria-label="Controles de reproducción">
    <div className="nova-output">
      <Activity size={18} aria-hidden="true"/>
      <div className="player-label">
        <strong role="status" title={name}>{name}{count > 1 && <small> · {count} activos</small>}</strong>
        <SignalMeter running={Boolean(count || preview)}/>
        {!preview && instance && <div className="nova-elapsed"><PlaybackProgress key={instance.key} instance={instance}/></div>}
      </div>
    </div>
    {keyboard && <span className="nova-keyboard-status" role="status" title={'Atajos de ' + keyboard}><Keyboard size={15}/> Atajos · {keyboard}</span>}
    <div className="player-controls">
      <MasterVolume savedVolume={savedVolume} saveVolume={saveVolume}/>
      <Button label="Detener todo" aria-label="Detener todo" icon={<Square size={15}/>} variant="secondary" className="nova-stop nova-luminous-control"
        endContent={<span className="nova-stop-shortcut"><Kbd keys="Espacio"/></span>} onClick={stop}/>
    </div>
  </footer>
}
