import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, AudioLines, BookmarkPlus, Check, Flag, Pause, Play, Plus, Save, Scissors, ZoomIn } from 'lucide-react'
import { audio } from '../audio/engine.ts'
import { frameRange } from '../audio/wav.ts'
import { db } from '../db.ts'
import { colors, errorText, formatTime, type RegionDraft, type Sound } from '../model.ts'
import type { Confirmation } from '../components/dialog.tsx'
import { RegionFields } from './RegionFields.tsx'
import { Waveform } from './Waveform.tsx'
import { persistDraft, saveRegion } from './save.ts'

interface Props {
  sound: Sound
  close: () => void
  confirm: (options: Confirmation) => Promise<boolean>
  notify: (message: string, error?: boolean) => void
}

export default function Editor({ sound, close, confirm, notify }: Props) {
  const [buffer, setBuffer] = useState<AudioBuffer>()
  const [error, setError] = useState('')
  const [regions, setRegions] = useState<RegionDraft[]>([])
  const [selected, setSelected] = useState<string>()
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [failures, setFailures] = useState<string[]>([])
  const [cursor, setCursor] = useState(0)
  const [mark, setMark] = useState<number>()
  const [zoom, setZoom] = useState(0)
  const [loop, setLoop] = useState(false)
  const [playing, setPlaying] = useState<'full' | 'region'>()
  const animation = useRef(0)
  const clock = useRef<(() => number) | undefined>(undefined)
  const operation = useRef(false)
  const region = regions.find(item => item.id === selected)
  const count = regions.filter(item => item.save).length

  useEffect(() => {
    let mounted = true
    Promise.all([audio.buffer(sound.id), db.drafts.get(sound.id)])
      .then(([decoded, draft]) => {
        if (!mounted) return
        setBuffer(decoded)
        setRegions(draft?.regions ?? [])
        setSelected(draft?.regions[0]?.id)
      })
      .catch(reason => { if (mounted) setError(errorText(reason)) })
    return () => {
      mounted = false
      audio.stopPreview()
      audio.forget(sound.id)
      cancelAnimationFrame(animation.current)
    }
  }, [sound.id])

  useEffect(() => {
    if (!dirty && !busy) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, busy])

  const fail = (reason: unknown) => notify(errorText(reason), true)

  function pause() {
    if (clock.current) setCursor(clock.current())
    audio.stopPreview()
  }

  async function preview(type: 'region' | 'full') {
    if (!buffer || (type === 'region' && !region)) return
    if (playing === type) return pause()
    const start = type === 'region' ? region!.start : cursor >= buffer.duration - 0.001 ? 0 : cursor
    const end = type === 'region' ? region!.end : buffer.duration
    try {
      frameRange(start, end, buffer.length, buffer.sampleRate)
      const read = await audio.playPreview(buffer, start, end, type === 'region' && loop, () => {
        if (clock.current) setCursor(clock.current())
        clock.current = undefined
        cancelAnimationFrame(animation.current)
        setPlaying(undefined)
      })
      if (!read) return
      clock.current = read
      setPlaying(type)
      function tick() {
        setCursor(read!())
        animation.current = requestAnimationFrame(tick)
      }
      tick()
    } catch (reason) { fail(reason) }
  }

  function seek(time: number) {
    pause()
    setCursor(time)
  }

  function selectRegion(id: string) {
    if (id !== selected && playing === 'region') pause()
    setSelected(id)
  }

  function add(start: number, end: number) {
    if (!buffer || operation.current) return
    try { frameRange(start, end, buffer.length, buffer.sampleRate) }
    catch (reason) { fail(reason); return }
    const id = crypto.randomUUID()
    setRegions(items => [...items, {
      id, start, end, name: `Fragmento ${items.length + 1}`, emoji: '',
      color: colors[items.length % colors.length], tags: '', save: true, dock: true, fadeIn: 0, fadeOut: 0,
    }])
    setSelected(id)
    setDirty(true)
  }

  function edit(id: string, change: Partial<RegionDraft>) {
    if (operation.current) return
    setRegions(items => items.map(item => item.id === id ? { ...item, ...change } : item))
    setDirty(true)
  }

  function remove(id: string) {
    pause()
    const remaining = regions.filter(item => item.id !== id)
    setRegions(remaining)
    setSelected(remaining[0]?.id)
    setDirty(true)
  }

  async function leave() {
    if (busy) return
    if (!dirty || await confirm({ title: '¿Salir del editor?', message: 'Se perderán los cambios desde el último guardado. Puedes cancelar y pulsar «Guardar borrador».', accept: 'Salir sin guardar', danger: true })) close()
  }

  async function saveDraft() {
    if (operation.current) return
    operation.current = true
    setBusy(true)
    try {
      await persistDraft(sound.id, regions)
      setDirty(false)
      notify('Borrador guardado.')
    } catch (reason) { fail(reason) }
    finally { operation.current = false; setBusy(false) }
  }

  async function save() {
    if (operation.current || !buffer || !count) return
    pause()
    setBusy(true)
    operation.current = true
    setFailures([])
    const pending = regions.filter(item => item.save)
    let remaining = [...regions]
    const errors: string[] = []
    let done = 0
    try {
      for (const [index, item] of pending.entries()) {
        setProgress(`Guardando ${index + 1} de ${pending.length} · ${item.name}`)
        await new Promise(resolve => setTimeout(resolve, 20))
        try {
          const next = remaining.filter(candidate => candidate.id !== item.id)
          await saveRegion(sound, buffer, item, next)
          remaining = next
          done++
          setRegions(next)
          if (selected === item.id) setSelected(undefined)
        } catch (reason) { errors.push(`${item.name || 'Sin nombre'}: ${errorText(reason)}`) }
      }
      setSelected(id => remaining.some(item => item.id === id) ? id : remaining[0]?.id)
      setFailures(errors)
      if (done) setDirty(false)
      if (done) notify(done === 1 ? '1 fragmento guardado.' : `${done} fragmentos guardados.`)
    } finally {
      setBusy(false)
      operation.current = false
      setProgress('')
    }
  }

  return <section className="editor">
    <button className="btn plain back" onClick={() => void leave()} disabled={busy}><ArrowLeft size={17}/> Volver a la biblioteca</button>
    <div className="page-head">
      <div><div className="section-kicker"><Scissors size={15}/> Editor de fragmentos</div><h1>{sound.name}</h1><p>Selecciona en la onda o marca los tiempos para recortar varios sonidos.</p></div>
      <div className="toolbar">
        <button className="btn secondary" onClick={() => void saveDraft()} disabled={!buffer || busy || !dirty}><BookmarkPlus size={17}/> Guardar borrador</button>
        <button className="btn primary" onClick={() => void save()} disabled={!buffer || busy || !count}><Save size={17}/> Guardar fragmentos{count > 0 ? ` (${count})` : ''}</button>
      </div>
    </div>
    <div role="status" className={progress ? 'status-inline' : 'sr-only'}>{progress}</div>
    {failures.length > 0 && <ul className="status-inline error-text" role="alert">{failures.map(message => <li key={message}>{message}</li>)}</ul>}
    {error && <p className="status-inline error-text" role="alert">{error}</p>}
    {!buffer && !error && <p className="status-inline"><AudioLines size={20}/> Decodificando audio…</p>}
    {buffer && <div className="editor-layout">
      <fieldset className="surface editor-wave" disabled={busy}>
        <div className="surface-heading"><h2>Forma de onda</h2><label className="zoom"><ZoomIn size={17}/><span>Zoom</span><input aria-label="Zoom" type="range" min={0} max={350} value={zoom} onChange={event => setZoom(event.target.valueAsNumber)} /></label></div>
        <Waveform buffer={buffer} regions={regions} selected={selected} cursor={cursor} zoom={zoom} select={selectRegion} edit={edit} add={add} seek={seek} />
        <div className="toolbar wave-actions">
          <button className="btn secondary" onClick={() => void preview('full')}>{playing === 'full' ? <Pause size={16}/> : <Play size={16}/>} {playing === 'full' ? 'Pausar' : 'Reproducir'}</button>
          <button className="btn secondary" onClick={() => setMark(cursor)}><Flag size={16}/> Marcar inicio{mark === undefined ? '' : ' · ' + formatTime(mark, true)}</button>
          <button className="btn secondary" disabled={mark === undefined || cursor - mark < 0.001} onClick={() => { if (mark !== undefined) add(mark, cursor); setMark(undefined) }}><Flag size={16}/> Marcar fin</button>
          <button className="btn secondary" onClick={() => { const start = Math.min(cursor, Math.max(0, buffer.duration - 1)); add(start, Math.min(buffer.duration, start + 1)) }}><Plus size={16}/> Añadir región</button>
        </div>
        <p className="hint">Arrastra sobre un área libre para crear una región. Ajusta sus bordes o escribe los tiempos exactos.</p>
      </fieldset>
      <fieldset className="surface region-panel" disabled={busy}>
        <div className="surface-heading"><h2>Regiones</h2><span className="count">{regions.length}</span></div>
        {!regions.length && <p className="hint">Las regiones que marques aparecerán aquí.</p>}
        <ul className="region-list">
          {regions.map(item => <li key={item.id} className={selected === item.id ? 'selected' : ''}>
            <label className="check-only" title="Guardar este fragmento"><input type="checkbox" aria-label={`Guardar ${item.name}`} checked={item.save} onChange={event => edit(item.id, { save: event.target.checked })}/></label>
            <button className="region-select" onClick={() => selectRegion(item.id)} aria-pressed={selected === item.id}><span className="region-dot" style={{ background: item.color }}/><span><strong>{item.emoji} {item.name || 'Sin nombre'}</strong><small>{formatTime(item.start, true)} – {formatTime(item.end, true)}</small></span></button>
            <button className={'icon-btn ' + (item.dock ? 'highlight' : '')} title="Añadir a favoritos al guardar" aria-label={`Añadir ${item.name} a favoritos`} aria-pressed={item.dock} onClick={() => edit(item.id, { dock: !item.dock })}>{item.dock ? <Check size={16}/> : <Plus size={16}/>}</button>
          </li>)}
        </ul>
        {region && <RegionFields key={region.id} region={region} buffer={buffer} update={change => edit(region.id, change)}
          preview={() => void preview('region')} remove={() => remove(region.id)} loop={loop}
          setLoop={value => { if (playing === 'region') pause(); setLoop(value) }}
          playing={playing === 'region'} report={fail}/>}
      </fieldset>
    </div>}
  </section>
}
