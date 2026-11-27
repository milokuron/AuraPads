import { useEffect, useRef, useState } from 'react'
import { AudioLines, Check, Scissors, Upload } from 'lucide-react'
import { importFile, LARGE_FILE, MAX_FILE } from '../imports.ts'
import { errorText, readableSize, type Sound } from '../model.ts'
import { Dialog, type Confirmation } from './dialog.tsx'

interface Result {
  filename: string
  sound?: Sound
  message?: string
  failed?: boolean
}

export function ImportDialog({ initial, close, cut, confirm }: {
  initial: File[]
  close: (showLibrary?: boolean) => void
  cut: (sound: Sound) => void
  confirm: (options: Confirmation) => Promise<boolean>
}) {
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [results, setResults] = useState<Result[]>([])
  const [drag, setDrag] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const started = useRef(false)
  const processing = useRef(false)

  async function importAll(files: File[]) {
    if (!files.length || processing.current) return
    processing.current = true
    setBusy(true)
    setResults([])
    void Promise.resolve().then(() => navigator.storage?.persist?.()).catch(error => {
      console.warn('[AuraPads] Almacenamiento persistente no disponible', error)
    })
    try {
      for (const [index, file] of files.entries()) {
        setProgress(`${index + 1} de ${files.length} · ${file.name}`)
        let result: Result = { filename: file.name }
        try {
          if (file.size > LARGE_FILE && file.size <= MAX_FILE && !await confirm({
            title: 'Archivo grande',
            message: `«${file.name}» ocupa ${readableSize(file.size)}. Decodificarlo puede usar bastante memoria antes de mostrar la forma de onda.`,
            accept: 'Continuar importación', cancel: 'Omitir archivo',
          })) result.message = 'Omitido.'
          else {
            const sound = await importFile(file, existing => confirm({
              title: 'Archivo idéntico',
              message: `«${file.name}» tiene el mismo contenido que «${existing.name}».`,
              accept: 'Importar igualmente', cancel: 'Omitir duplicado',
            }))
            if (sound) result.sound = sound
            else result.message = 'Duplicado omitido.'
          }
        } catch (reason) { result = { ...result, failed: true, message: errorText(reason) } }
        setResults(previous => [...previous, result])
      }
    } finally {
      setProgress('')
      setBusy(false)
      processing.current = false
    }
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    void importAll(initial)
  }, [initial])

  return <Dialog title="Importar archivos" close={() => { if (!busy) close() }}>
    <p className="hint">Elige archivos locales de audio o video. Su pista debe ser compatible con este navegador.</p>
    <input ref={picker} aria-label="Seleccionar archivos de audio o video" type="file" hidden multiple onChange={event => {
      void importAll(Array.from(event.target.files ?? []))
      event.target.value = ''
    }}/>
    <button className={'drop-zone ' + (drag ? 'drop-active' : '')} disabled={busy}
      onClick={() => picker.current?.click()} onDragOver={event => { event.preventDefault(); if (!busy) setDrag(true) }}
      onDragLeave={() => setDrag(false)} onDrop={event => {
        event.preventDefault()
        event.stopPropagation()
        setDrag(false)
        void importAll(Array.from(event.dataTransfer.files))
      }}>
      <Upload size={24}/><strong>Seleccionar archivos</strong><span>o arrástralos aquí</span>
    </button>
    {progress && <p className="status-inline" role="status"><AudioLines size={17}/> {progress}</p>}
    {!!results.length && <ul className="import-results">{results.map((result, index) => <li key={index}>
      <div>
        <strong>{result.sound && <Check size={15}/>} {result.filename}</strong>
        {result.message && <span className={result.failed ? 'error-text' : 'hint'}>{result.message}</span>}
      </div>
      {result.sound && <button className="btn secondary" disabled={busy} onClick={() => cut(result.sound!)}><Scissors size={15}/> Recortar</button>}
    </li>)}</ul>}
    <p className="hint">Puedes registrar una URL y notas en «Editar sonido» después de importar.</p>
    <div className="dialog-actions"><button className="btn secondary" disabled={busy}
      onClick={() => close(results.some(result => !!result.sound))}>{results.some(result => !!result.sound) ? 'Ir a la biblioteca' : 'Cerrar'}</button></div>
  </Dialog>
}
