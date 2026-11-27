import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { audio } from '../audio/engine.ts'

const rangeKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']

export function MasterVolume({ savedVolume, saveVolume }: {
  savedVolume: number
  saveVolume: (volume: number) => Promise<boolean>
}) {
  const [draft, setDraft] = useState<number>()
  const [muted, setMuted] = useState(false)
  const saved = useRef(savedVolume)
  const queued = useRef<number>(undefined)
  const saving = useRef<Promise<boolean>>(undefined)
  const pointer = useRef<number>(undefined)
  const timer = useRef<number>(undefined)
  const volume = draft ?? savedVolume
  const percent = Math.round(volume * 1000) / 10
  const label = percent.toString().replace('.', ',') + '%'

  useLayoutEffect(() => {
    saved.current = savedVolume
    if (draft === undefined) audio.setMasterVolume(savedVolume)
    else if (draft === savedVolume && queued.current === undefined && !saving.current) setDraft(undefined)
  }, [draft, savedVolume])

  function commit() {
    window.clearTimeout(timer.current)
    const value = queued.current
    if (value === undefined) return
    queued.current = undefined
    if (value === saved.current && !saving.current) {
      setDraft(undefined)
      return
    }
    const request = saveVolume(value)
    saving.current = request
    void request.then(ok => {
      if (saving.current !== request) return
      saving.current = undefined
      if (queued.current === undefined && (!ok || saved.current === value)) setDraft(undefined)
    })
  }

  const finishPointer = useEffectEvent((event: PointerEvent) => {
    if (event.pointerId !== pointer.current) return
    pointer.current = undefined
    commit()
  })
  useEffect(() => {
    const finish = (event: PointerEvent) => finishPointer(event)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    return () => {
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      window.clearTimeout(timer.current)
    }
  }, [])

  function adjust(value: number) {
    queued.current = value
    audio.setMasterVolume(value)
    setDraft(value)
    if (pointer.current === undefined) {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(commit, 140)
    }
  }

  return <div className="master">
    <button className="master-mute nova-luminous-control" type="button" aria-label="Silenciar salida" aria-pressed={muted}
      title={muted ? 'Restaurar salida al volumen ajustado' : 'Silenciar salida'} onClick={() => {
        audio.setMuted(!muted)
        setMuted(!muted)
      }}>
      {muted || !volume ? <VolumeX size={19} aria-hidden="true"/> : <Volume2 size={19} aria-hidden="true"/>}
    </button>
    <input className="master-volume" aria-label="Volumen maestro" type="range" min={0} max={1} step={0.001}
      value={volume} aria-valuetext={label} style={{ '--volume-fill': `${percent}%` } as CSSProperties}
      onPointerDown={event => {
        if (event.isPrimary && event.button === 0) {
          pointer.current = event.pointerId
          window.clearTimeout(timer.current)
        }
      }} onKeyUp={event => {
        if (pointer.current === undefined && rangeKeys.includes(event.key)) commit()
      }} onBlur={() => {
        pointer.current = undefined
        commit()
      }} onChange={event => adjust(event.currentTarget.valueAsNumber)}/>
    <span style={{ minWidth: '5.5ch' }}>{label}</span>
  </div>
}
