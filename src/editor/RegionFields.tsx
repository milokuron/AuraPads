import { useEffect, useState } from 'react'
import { Play, Repeat2, Trash2 } from 'lucide-react'
import { fadeFrames, frameRange, parseTime } from '../audio/wav.ts'
import { formatTime, type RegionDraft } from '../model.ts'

interface Props {
  region: RegionDraft
  buffer: AudioBuffer
  update: (change: Partial<RegionDraft>) => void
  preview: () => void
  remove: () => void
  loop: boolean
  setLoop: (value: boolean) => void
  playing: boolean
  report: (error: unknown) => void
}

export function RegionFields({ region, buffer, update, preview, remove, loop, setLoop, playing, report }: Props) {
  const [start, setStart] = useState(formatTime(region.start, true))
  const [end, setEnd] = useState(formatTime(region.end, true))
  useEffect(() => {
    setStart(formatTime(region.start, true))
    setEnd(formatTime(region.end, true))
  }, [region.start, region.end])

  function changeTimes() {
    try {
      const first = parseTime(start)
      const last = Math.min(parseTime(end), buffer.duration)
      frameRange(first, parseTime(end), buffer.length, buffer.sampleRate)
      update({ start: first, end: last })
    } catch (error) { report(error) }
  }
  let fadeError = ''
  try {
    fadeFrames(region.fadeIn, region.fadeOut, region.end - region.start)
  } catch (error) { fadeError = (error as Error).message }

  return <div className="region-fields">
    <div className="toolbar region-preview">
      <button className="btn secondary" onClick={preview}><Play size={15}/>{playing ? 'Pausar selección' : 'Preescuchar'}</button>
      <button className={'icon-btn ' + (loop ? 'highlight' : '')} aria-label="Bucle de selección" aria-pressed={loop} onClick={() => setLoop(!loop)}><Repeat2 size={18}/></button>
      <button className="icon-btn delete-btn" aria-label="Quitar región" onClick={remove}><Trash2 size={17}/></button>
    </div>
    <div className="form-grid">
      <label className="wide">Nombre<input maxLength={120} value={region.name} onChange={event => update({ name: event.target.value })} /></label>
      <label>Emoji<input maxLength={16} placeholder="🔊" value={region.emoji} onChange={event => update({ emoji: event.target.value })} /></label>
      <label>Color<input type="color" value={region.color} onChange={event => update({ color: event.target.value })} /></label>
      <label>Inicio<input value={start} onChange={event => setStart(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') changeTimes() }} /></label>
      <label>Fin<input value={end} onChange={event => setEnd(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') changeTimes() }} /></label>
      <button className="btn secondary wide" onClick={changeTimes}>Aplicar tiempos</button>
      <label className="wide">Etiquetas<input maxLength={4096} placeholder="Separadas por comas" value={region.tags} onChange={event => update({ tags: event.target.value })} /></label>
      <label>Fundido de entrada (ms)<input type="number" min={0} step={1} value={region.fadeIn} onChange={event => update({ fadeIn: Math.max(0, Math.round(Number(event.target.value))) })} /></label>
      <label>Fundido de salida (ms)<input type="number" min={0} step={1} value={region.fadeOut} onChange={event => update({ fadeOut: Math.max(0, Math.round(Number(event.target.value))) })} /></label>
    </div>
    {fadeError && <p className="error-text">{fadeError}</p>}
  </div>
}
