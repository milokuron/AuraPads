import { useEffect, useRef, useState } from 'react'
import WaveSurfer from 'wavesurfer.js'
import Regions from 'wavesurfer.js/dist/plugins/regions.esm.js'
import { formatTime, type RegionDraft } from '../model.ts'

interface Props {
  buffer: AudioBuffer
  regions: RegionDraft[]
  selected: string | undefined
  cursor: number
  zoom: number
  select: (id: string) => void
  edit: (id: string, change: Partial<RegionDraft>) => void
  add: (start: number, end: number) => void
  seek: (time: number) => void
}

function peaksOf(buffer: AudioBuffer) {
  const length = Math.min(buffer.length, 18000)
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, channel) => buffer.getChannelData(channel))
  const peaks = new Float32Array(length)
  for (let index = 0; index < length; index++) {
    const from = Math.floor(index * buffer.length / length)
    const to = Math.floor((index + 1) * buffer.length / length)
    let peak = 0
    for (const channel of channels) {
      for (let frame = from; frame < to; frame++) {
        if (Math.abs(channel[frame]) > Math.abs(peak)) peak = channel[frame]
      }
    }
    peaks[index] = peak
  }
  return peaks
}

export function Waveform(props: Props) {
  const host = useRef<HTMLDivElement>(null)
  const wave = useRef<WaveSurfer | null>(null)
  const overlays = useRef<Regions | null>(null)
  const current = useRef(props)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  current.current = props

  useEffect(() => {
    if (!host.current) return
    const regions = Regions.create()
    const instance = WaveSurfer.create({
      container: host.current,
      height: 152, waveColor: '#7e709e', progressColor: '#c3ff6a', cursorColor: '#f0ffd9',
      barWidth: 2, barGap: 2, barRadius: 2, dragToSeek: false, autoCenter: false,
      plugins: [regions],
    })
    wave.current = instance
    overlays.current = regions
    const disableDrag = regions.enableDragSelection({ color: '#a78bfa66' })
    regions.on('region-created', region => {
      if (current.current.regions.some(item => item.id === region.id)) return
      const { start, end } = region
      region.remove()
      if (end - start >= 0.001) current.current.add(start, end)
    })
    regions.on('region-updated', region => current.current.edit(region.id, { start: region.start, end: region.end }))
    regions.on('region-clicked', (region, event) => {
      event.stopPropagation()
      current.current.select(region.id)
    })
    instance.on('interaction', time => current.current.seek(time))
    let mounted = true
    void instance.load('', [peaksOf(props.buffer)], props.buffer.duration)
      .then(() => { if (mounted) setReady(true) })
      .catch(() => { if (mounted) setFailed(true) })
    return () => {
      mounted = false
      disableDrag()
      instance.destroy()
      wave.current = null
      overlays.current = null
    }
  }, [props.buffer])

  useEffect(() => {
    if (ready) wave.current?.zoom(props.zoom)
  }, [ready, props.zoom])

  useEffect(() => {
    if (ready) wave.current?.setTime(props.cursor)
  }, [ready, props.cursor])

  useEffect(() => {
    if (!ready || !overlays.current) return
    const plugin = overlays.current
    const active = new Map(plugin.getRegions().map(region => [region.id, region]))
    for (const draft of props.regions) {
      const options = { id: draft.id, start: draft.start, end: draft.end,
        color: draft.color + (props.selected === draft.id ? '64' : '30'), minLength: 0.001 }
      const region = active.get(draft.id)
      if (region) {
        region.setOptions(options)
        active.delete(draft.id)
      } else plugin.addRegion(options)
    }
    for (const leftover of active.values()) leftover.remove()
  }, [ready, props.regions, props.selected])

  return <>
    <div className="wave-panel">
      <div ref={host} />
      {failed && <p className="error-text">No se pudo dibujar la forma de onda. Puedes marcar fragmentos con el cursor inferior.</p>}
    </div>
    <div className="wave-time">
      <span>{formatTime(props.cursor, true)}</span>
      <input aria-label="Posición del cursor" type="range" min={0} max={props.buffer.duration} step={0.001}
        value={props.cursor} onChange={event => props.seek(event.currentTarget.valueAsNumber)} />
      <span>{formatTime(props.buffer.duration, true)}</span>
    </div>
  </>
}
