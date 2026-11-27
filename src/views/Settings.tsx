import { useEffect, useRef, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Selector } from '@astryxdesign/core/Selector'
import { Archive, AudioLines, Database, Download, HardDrive, RotateCcw, ShieldCheck, Upload } from 'lucide-react'
import { download, exportBackup, inspectBackup, restoreBackup, type Backup } from '../backup/zip.ts'
import { serializeCatalog } from '../backup/catalog.ts'
import { audio } from '../audio/engine.ts'
import { resetStats } from '../db.ts'
import { errorText, readableSize, type Preferences, type Sound } from '../model.ts'
import { Dialog, type Confirmation } from '../components/dialog.tsx'

interface Props {
  preferences: Preferences
  update: (change: Partial<Preferences>) => void
  sounds: Sound[]
  notify: (message: string, error?: boolean) => void
  confirm: (options: Confirmation) => Promise<boolean>
  restoreStarted: (busy: boolean) => void
}

export function Settings({ preferences, update, sounds, notify, confirm, restoreStarted }: Props) {
  const [storage, setStorage] = useState<StorageEstimate>()
  const [persisted, setPersisted] = useState(false)
  const [canPersist, setCanPersist] = useState(false)
  const [busy, setBusy] = useState('')
  const [backup, setBackup] = useState<Backup>()
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    let mounted = true
    const unavailable = (error: unknown) => console.warn('[AuraPads] Información de almacenamiento no disponible', error)
    void Promise.resolve().then(() => navigator.storage?.estimate?.())
      .then(value => { if (mounted) setStorage(value) }).catch(unavailable)
    void Promise.resolve().then(() => {
      if (mounted) setCanPersist(typeof navigator.storage?.persist === 'function')
      return navigator.storage?.persisted?.()
    }).then(value => { if (mounted) setPersisted(value === true) }).catch(unavailable)
    return () => { mounted = false }
  }, [sounds.length])
  const size = sounds.reduce((total, sound) => total + sound.size, 0)

  async function run(task: () => Promise<void>, label: string) {
    setBusy(label)
    restoreStarted(true)
    try { await task() }
    catch (error) { notify(errorText(error), true) }
    finally { setBusy(''); restoreStarted(false) }
  }

  async function restore(mode: 'merge' | 'replace') {
    if (!backup || busy) return
    setBackup(undefined)
    if (mode === 'replace' && !await confirm({ title: '¿Reemplazar la biblioteca?', message: 'Se eliminarán los sonidos, borradores y preferencias locales. El respaldo ocupará su lugar.', danger: true, accept: 'Reemplazar biblioteca' })) {
      setBackup(backup)
      return
    }
    await run(async () => {
      audio.stopAll()
      sounds.forEach(sound => audio.forget(sound.id))
      const result = await restoreBackup(backup, mode)
      const changes = [
        result.rekeyed ? `${result.rekeyed} identificadores en conflicto reasignados` : '',
        result.skippedKeys ? `${result.skippedKeys} atajos en conflicto omitidos` : '',
      ].filter(Boolean)
      notify(`Respaldo restaurado. ${result.imported} sonidos importados${changes.length ? ' · ' + changes.join(' · ') : ''}.`)
    }, 'Restaurando respaldo…')
  }

  return <section>
    <div className="page-head"><div><h1>Configuración</h1><p>Ajusta la reproducción y administra tus datos locales.</p></div></div>
    <div className="settings-grid">
      <section className="surface settings-card">
        <div className="settings-title"><div className="setting-icon purple"><AudioLines size={21}/></div><h2>Reproducción</h2></div>
        <label>Modo<select value={preferences.mode} onChange={event => {
          const mode = event.currentTarget.value
          if (mode === 'exclusive' || mode === 'layered') update({ mode })
        }}>
          <option value="exclusive">Exclusivo</option>
          <option value="layered">Superpuesto</option>
        </select></label>
        <p className="hint">Superpuesto suma sonidos distintos. Exclusivo sustituye los sonidos activos con el siguiente disparo.</p>
        <Selector label="Al volver a pulsar el mismo sonido" value={preferences.repeat} width="100%"
          options={[{ value: 'restart', label: 'Reiniciar' }, { value: 'stop', label: 'Detener' },
            { value: 'layer', label: 'Superponer otra instancia' }]}
          onChange={repeat => { if (repeat === 'restart' || repeat === 'stop' || repeat === 'layer') update({ repeat }) }}/>
        <label>Fundido de reproducción (ms)<input type="number" min={0} max={1000} step={1} value={preferences.fadeMs} onChange={event => update({ fadeMs: Math.max(0, Math.min(1000, Math.round(Number(event.target.value)))) })}/></label>
        <p className="hint">La regla de repetición se aplica al volver a disparar el mismo sonido desde Pads o por atajo. En Exclusivo, «Superponer otra instancia» permite repetir ese mismo sonido. Usa 0 ms para desactivar los fundidos.</p>
      </section>
      <section className="surface settings-card">
        <div className="settings-title"><div className="setting-icon green"><Database size={20}/></div><h2>Almacenamiento</h2></div>
        <div className="storage-number">{readableSize(size)}<small>en archivos importados y fragmentos</small></div>
        {storage?.quota !== undefined && <p className="hint">Cuota estimada del navegador · {readableSize(storage.quota)}<br/>Uso estimado del sitio · {readableSize(storage.usage ?? 0)}</p>}
        <p className="hint">Borrar los datos del sitio elimina la biblioteca guardada en este navegador.</p>
        <button className="btn secondary" disabled={persisted || !canPersist || !!busy} onClick={() => void run(async () => {
          const success = await navigator.storage.persist()
          setPersisted(success)
          notify(success ? 'Almacenamiento persistente concedido.' : 'El navegador mantuvo el almacenamiento estándar.', !success)
        }, 'Solicitando almacenamiento…')}><ShieldCheck size={17}/> {persisted ? 'Almacenamiento persistente activo' : canPersist ? 'Solicitar almacenamiento persistente' : 'Almacenamiento persistente no disponible'}</button>
      </section>
      <section className="surface settings-card">
        <div className="settings-title"><div className="setting-icon blue"><Archive size={20}/></div><h2>Respaldos</h2></div>
        <p className="hint">El ZIP incluye archivos, borradores, favoritos, estadísticas y preferencias.</p>
        <div className="toolbar">
          <Button variant="primary" label="Exportar respaldo" icon={<Download size={17}/>} isDisabled={!!busy} onClick={() => void run(async () => {
            await download(await exportBackup(), `AuraPads-${new Date().toISOString().slice(0, 10)}.zip`)
            notify('Respaldo exportado.')
          }, 'Preparando respaldo…')}/>
          <Button variant="secondary" label="Restaurar ZIP" icon={<Upload size={17}/>} isDisabled={!!busy} onClick={() => input.current?.click()}/>
          <Button variant="secondary" label="Exportar catálogo JSON" icon={<Download size={17}/>} isDisabled={!!busy} onClick={() => void run(async () => {
            const catalog = new Blob([serializeCatalog(sounds)], { type: 'application/json' })
            await download(catalog, 'catalogo-sonidos.json')
            notify('Catálogo exportado.')
          }, 'Preparando catálogo…')}/>
          <input type="file" accept=".zip,application/zip" aria-label="Seleccionar respaldo ZIP" ref={input} hidden onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void run(async () => setBackup(await inspectBackup(file)), 'Validando respaldo…')
          }}/>
        </div>
        <p className="hint" role="status">{busy}</p>
      </section>
      <section className="surface settings-card">
        <div className="settings-title"><div className="setting-icon pink"><HardDrive size={20}/></div><h2>Estadísticas</h2></div>
        <p className="hint">{sounds.reduce((total, sound) => total + sound.plays, 0)} reproducciones registradas.</p>
        <button className="btn secondary" disabled={!!busy} onClick={async () => {
          if (await confirm({ title: '¿Reiniciar estadísticas?', message: 'Los contadores volverán a cero y se vaciarán las vistas de más usados y recientes.', accept: 'Reiniciar', danger: true })) {
            void run(async () => { await resetStats(); notify('Estadísticas reiniciadas.') }, 'Reiniciando estadísticas…')
          }
        }}><RotateCcw size={16}/> Reiniciar estadísticas</button>
      </section>
    </div>
    {backup && <Dialog title="Restaurar respaldo" close={() => setBackup(undefined)}>
      <p className="hint">Se validaron {backup.manifest.sounds.length} sonidos y {backup.manifest.drafts.length} borradores.</p>
      <p className="hint">Combinar conserva las preferencias locales y añade copias cuando coinciden los identificadores. Los atajos en conflicto se omiten. Reemplazar usa los datos y preferencias del ZIP.</p>
      <div className="dialog-actions">
        <button className="btn secondary" onClick={() => setBackup(undefined)}>Cancelar</button>
        <button className="btn danger" onClick={() => void restore('replace')}>Reemplazar</button>
        <button className="btn primary" onClick={() => void restore('merge')}>Combinar</button>
      </div>
    </Dialog>}
  </section>
}
