import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, LayoutGrid, LibraryBig, Settings2, Upload } from 'lucide-react'
import { audio } from './audio/engine.ts'
import { addSounds, db, fileFor, nextOrder, recordPlayback, removeSounds, setFavorites } from './db.ts'
import { defaults, errorText, normalizeTags, type Preferences, type Sound } from './model.ts'
import { ConfirmDialog, Dialog, type Confirmation } from './components/dialog.tsx'
import { ImportDialog } from './components/ImportDialog.tsx'
import { Player } from './components/Player.tsx'
import { FestivalSky } from './components/FestivalSky.tsx'
import { markReady, playbackInput, type PlaybackInput } from './audio/diagnostics.ts'
import { defaultAuroraPattern, isAuroraPattern } from './aurora.ts'
import { NovaNavigation } from './components/NovaNavigation.tsx'
import { Banner } from '@astryxdesign/core/Banner'
import { SoundForm } from './components/SoundForm.tsx'
import { Dock } from './views/Dock.tsx'
import type { LibraryActions } from './views/Library.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { isLibrarySort, type LibraryViewState } from './library-state.ts'
import { inPanel, panelDigit, panelSoundKeys, panelTitle, starterPanels, validDockPanels } from './dock-panels.ts'
import type { ChangePanels } from './views/DockPanels.tsx'

const Library = lazy(() => import('./views/Library.tsx').then(module => ({ default: module.Library })))
const Settings = lazy(() => import('./views/Settings.tsx').then(module => ({ default: module.Settings })))
const Editor = lazy(() => import('./editor/Editor.tsx'))

const destinations = [
  { id: 'dock', label: 'Pads', icon: LayoutGrid },
  { id: 'library', label: 'Biblioteca', icon: LibraryBig },
  { id: 'settings', label: 'Configuración', icon: Settings2 },
] as const
type Page = typeof destinations[number]['id']

interface Prompt { options: Confirmation; resolve: (answer: boolean) => void }

export default function App() {
  const [page, setPage] = useState<Page>('dock')
  const [editing, setEditing] = useState<Sound>()
  const [cutting, setCutting] = useState<Sound>()
  const [importing, setImporting] = useState<File[]>()
  const [batch, setBatch] = useState<string[]>()
  const [tagText, setTagText] = useState('')
  const [tagAction, setTagAction] = useState<'add' | 'remove'>('add')
  const [prompt, setPrompt] = useState<Prompt>()
  const [notice, setNotice] = useState<{ message: string; error: boolean }>()
  const [fatal, setFatal] = useState('')
  const [drag, setDrag] = useState(false)
  const [working, setWorking] = useState(false)
  const [keyboardPanel, setKeyboardPanel] = useState<string>()
  const [backgroundPaused, setBackgroundPaused] = useState(false)
  const dragDepth = useRef(0)
  const libraryView = useRef<LibraryViewState>({ search: '', kind: 'all', tag: '', favoritesOnly: false, scroll: 0 })
  const query = useLiveQuery(async () => {
    try {
      return await db.transaction('r', db.sounds, db.preferences, async () => ({
        sounds: await db.sounds.toArray(),
        preferences: await db.preferences.get('settings') ?? defaults,
      }))
    } catch (reason) { setFatal(errorText(reason)); return undefined }
  }, [])
  const sounds = query?.sounds ?? []
  const preferences = query?.preferences ?? defaults
  const auroraPattern = isAuroraPattern(preferences.auroraPattern) ? preferences.auroraPattern : defaultAuroraPattern
  const panels = preferences.dockPanels ?? starterPanels
  const currentPanel = panels.find(panel => panel.id === keyboardPanel)
  const active = useSyncExternalStore(audio.subscribe, audio.snapshot)
  const preview = useSyncExternalStore(audio.subscribe, audio.previewSnapshot)

  useEffect(() => { markReady('app') }, [])
  useEffect(() => { if (query) markReady('library') }, [query])

  useEffect(() => { audio.configure(preferences) }, [preferences])
  useEffect(() => {
    if (page !== 'dock' || !currentPanel || editing || cutting || importing || batch || prompt || working) {
      setKeyboardPanel(undefined)
    }
  }, [page, currentPanel, editing, cutting, importing, batch, prompt, working])
  useLayoutEffect(() => {
    if (page !== 'library' || cutting) window.scrollTo(0, 0)
  }, [page, cutting])
  useEffect(() => {
    if (!notice || notice.error) return
    const timer = window.setTimeout(() => setNotice(undefined), 4800)
    return () => window.clearTimeout(timer)
  }, [notice])

  function notify(message: string, error = false) {
    setNotice({ message, error })
  }
  function fail(reason: unknown) {
    notify(errorText(reason), true)
  }
  function confirm(options: Confirmation) {
    return new Promise<boolean>(resolve => setPrompt({ options, resolve }))
  }
  function play(sound: Sound, input?: PlaybackInput) {
    void audio.play(sound, () => { void recordPlayback(sound.id).catch(fail) }, input).catch(fail)
  }

  useEffect(() => {
    const shortcuts = (event: KeyboardEvent) => {
      if (cutting || working || event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented
          || document.querySelector('dialog:is([open], :popover-open), [data-dragging="true"]')) return
      const target = event.target instanceof HTMLElement ? event.target : null
      if (target?.isContentEditable || target?.closest('input:not(.master-volume),textarea,select,[role="textbox"],[role="combobox"],[role="listbox"],[role="menu"],[role="menuitem"]')) return
      if (page === 'dock') {
        const digit = panelDigit(event)
        const next = digit && panels.find(panel => panel.shortcut === digit)
        if (next) {
          event.preventDefault()
          setKeyboardPanel(next.id)
          document.getElementById('dock-panel-' + next.id)?.scrollIntoView({ block: 'nearest' })
          return
        }
        if (currentPanel && event.key === 'Escape') {
          event.preventDefault()
          setKeyboardPanel(undefined)
          return
        }
      }
      if (event.code === 'Space') {
        const control = target?.closest('button,a,summary,[role="button"]')
        if (control && (!control.hasAttribute('data-playback-trigger') || !audio.hasPlayback())) return
        event.preventDefault()
        audio.stopAll()
        return
      }
      const key = event.key.toLowerCase()
      if (!panelSoundKeys.includes(key)) return
      const scoped = page === 'dock' ? currentPanel : undefined
      const binding = scoped?.keys.find(item => item.key === key)
      const sound = scoped
        ? sounds.find(sound => sound.id === binding?.soundId && inPanel(sound, scoped))
        : sounds.find(sound => sound.shortcut === key)
      if (sound) {
        event.preventDefault()
        play(sound, playbackInput(event))
      }
    }
    window.addEventListener('keydown', shortcuts)
    return () => window.removeEventListener('keydown', shortcuts)
  }, [query, cutting, working, page, panels, currentPanel])

  function navigate(next: Page) {
    if (cutting || working) return
    if (page === 'library' && next !== page) libraryView.current.scroll = window.scrollY
    setPage(next)
  }

  function startImport(files: File[] = []) {
    if (!cutting && !working && !editing && !prompt && !batch) setImporting(files)
  }

  function startEditor(sound: Sound) {
    if (page === 'library') libraryView.current.scroll = window.scrollY
    audio.stopAll()
    setImporting(undefined)
    setPage('library')
    setCutting(sound)
  }

  async function openEditor(sound: Sound) {
    if (sound.size > 48 * 1024 ** 2 && !await confirm({
      title: 'Abrir archivo grande', message: 'El editor decodifica el audio completo. Puede usar bastante memoria.',
      accept: 'Abrir editor',
    })) return
    startEditor(sound)
  }

  function update(change: Partial<Preferences>) {
    audio.configure({ ...preferences, ...change })
    void db.preferences.update('settings', change).catch(fail)
  }

  async function saveVolume(volume: number) {
    try {
      await db.preferences.update('settings', { volume })
      return true
    } catch (reason) {
      fail(reason)
      return false
    }
  }

  const changePanels: ChangePanels = change => {
    void db.transaction('rw', db.preferences, async () => {
      const current = await db.preferences.get('settings') ?? defaults
      const dockPanels = change(current.dockPanels ?? starterPanels)
      if (!validDockPanels(dockPanels)) throw new Error('No se pudo guardar el panel. Comprueba que los atajos no estén repetidos.')
      await db.preferences.put({ ...current, dockPanels })
    }).catch(fail)
  }

  async function reorder(ids: string[]) {
    await db.transaction('rw', db.sounds, async () => {
      const favorites = (await db.sounds.orderBy('order').toArray()).filter(sound => sound.favorite)
      const current = new Set(favorites.map(sound => sound.id))
      const ordered = [...ids.filter(id => current.has(id)), ...favorites.map(sound => sound.id).filter(id => !ids.includes(id))]
      let order = await nextOrder()
      for (const id of ordered) await db.sounds.update(id, { order: order++ })
    })
  }

  const actions: LibraryActions = {
    togglePlayback: (sound, input) => {
      if (audio.hasPlayback(sound.id)) audio.stop(sound.id)
      else play(sound, input)
    },
    edit: setEditing, cut: sound => { void openEditor(sound) },
    favorite: (ids, value) => { void setFavorites(ids, value).catch(fail) },
    tags: ids => { setTagText(''); setTagAction('add'); setBatch(ids) },
    importFiles: startImport,
    duplicate: sound => {
      void (async () => {
        const blob = await fileFor(sound.id)
        await addSounds([{ blob, sound: { ...sound, id: crypto.randomUUID(),
          name: sound.name.slice(0, 485) + ' (copia)', favorite: false, order: 0, plays: 0, lastPlayed: null,
          createdAt: Date.now(), shortcut: '',
        } }])
        notify('Copia creada.')
      })().catch(fail)
    },
    remove: ids => {
      void (async () => {
        if (await confirm({
          title: ids.length === 1 ? '¿Eliminar sonido?' : `¿Eliminar ${ids.length} sonidos?`,
          message: 'Se borrarán los archivos seleccionados y sus borradores. Los fragmentos que no selecciones seguirán disponibles.',
          accept: 'Eliminar', danger: true,
        })) {
          ids.forEach(id => audio.forget(id))
          await removeSounds(ids)
          notify(ids.length === 1 ? 'Sonido eliminado.' : `${ids.length} sonidos eliminados.`)
        }
      })().catch(fail)
    },
    export: (items, zip) => {
      if (working) return
      setWorking(true)
      void (async () => {
        try {
          notify('Preparando exportación…')
          const { download, exportSelection, exportWav, safeName } = await import('./backup/zip.ts')
          if (zip) await download(await exportSelection(items), 'AuraPads-sonidos.zip')
          else await download(await exportWav(items[0]), safeName(items[0].name) + '.wav')
          notify(zip ? 'ZIP exportado.' : 'WAV exportado.')
        } catch (reason) { fail(reason) }
        finally { setWorking(false) }
      })()
    },
  }

  const current = destinations.find(item => item.id === page)!

  return <div className={`app festival-nova${drag ? ' file-drag' : ''}`}
    onDragEnter={event => {
      if (cutting || working || importing || document.querySelector('dialog:is([open], :popover-open)') || !event.dataTransfer.types.includes('Files')) return
      event.preventDefault()
      dragDepth.current++
      setDrag(true)
    }} onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault() }}
    onDragLeave={() => {
      dragDepth.current = Math.max(0, dragDepth.current - 1)
      if (!dragDepth.current) setDrag(false)
    }} onDrop={event => {
      if (!event.dataTransfer.files.length) return
      event.preventDefault()
      dragDepth.current = 0
      setDrag(false)
      if (!importing) startImport(Array.from(event.dataTransfer.files))
    }}>
    <a className="skip" href="#main">Saltar al contenido</a>
    {page === 'dock' && <FestivalSky paused={backgroundPaused} pattern={auroraPattern}/>}
    <NovaNavigation destinations={destinations} page={page} navigate={navigate} disabled={!!cutting || working}
      background={page === 'dock' && !cutting ? { paused: backgroundPaused, pattern: auroraPattern,
        toggle: () => setBackgroundPaused(previous => !previous), selectPattern: auroraPattern => update({ auroraPattern }) } : undefined}/>
    <div className="workspace">
      {cutting && <header className="topbar"><div className="crumb"><current.icon size={17}/>
        <span>{current.label}</span><ChevronRight size={15}/><span>Editor</span>
      </div></header>}
      <main className="main" id="main" tabIndex={-1}>
        {fatal ? <p className="status-inline error-text" role="alert">No se pudo abrir la biblioteca. {fatal}</p> :
          !query ? <p role="status" className="status-inline">Abriendo biblioteca…</p> :
          <ErrorBoundary key={cutting?.id ?? page} area={cutting ? 'el editor' : { dock: 'la Mesa de Pads', library: 'la biblioteca', settings: 'Configuración' }[page]}
            exit={cutting ? () => setCutting(undefined) : undefined}>
          <Suspense fallback={<p role="status" className="status-inline">Cargando…</p>}>
            {cutting ? <Editor key={cutting.id} sound={cutting} close={() => setCutting(undefined)} confirm={confirm} notify={notify}/> :
            page === 'dock' ? <Dock sounds={sounds} active={active} play={play} edit={setEditing} unfavorite={sound => actions.favorite([sound.id], false)}
              panels={panels} keyboardPanel={currentPanel?.id} changePanels={changePanels}
              mode={preferences.mode} openPlaybackSettings={() => navigate('settings')}
              toggleKeyboardPanel={id => setKeyboardPanel(current => current === id ? undefined : id)}
              reorder={ids => { void reorder(ids).catch(fail) }}/> :
            page === 'library' ? <Library sounds={sounds} active={active} actions={actions} view={libraryView.current} importDisabled={working}
              sort={isLibrarySort(preferences.librarySort) ? preferences.librarySort : 'newest'}
              setSort={librarySort => update({ librarySort })}/> :
            <Settings preferences={preferences} update={update} sounds={sounds} notify={notify} confirm={confirm} restoreStarted={setWorking}/>}
          </Suspense></ErrorBoundary>}
      </main>
    </div>
    <Player savedVolume={preferences.volume} sounds={sounds} keyboard={currentPanel ? panelTitle(currentPanel) : undefined} preview={preview ? cutting?.name : undefined}
      saveVolume={saveVolume} stop={() => audio.stopAll()}/>
    {drag && <div className="drag-overlay"><Upload size={33}/><strong>Suelta los archivos para importarlos</strong></div>}
    {notice && <div className="nova-notice" role={notice.error ? 'alert' : 'status'}>
      <Banner status={notice.error ? 'error' : 'success'} key={notice.message} title={notice.message} isDismissable onDismiss={() => setNotice(undefined)}/>
    </div>}
    {importing && <ImportDialog initial={importing} confirm={confirm} cut={sound => { void openEditor(sound) }}
      close={showLibrary => { setImporting(undefined); if (showLibrary) navigate('library') }}/>}
    {editing && <SoundForm key={editing.id} sound={editing} sounds={sounds} close={() => {
      setEditing(undefined)
      if (page === 'library') {
        // Wait for Astryx to remove the dialog and finish its own focus restoration.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          const opener = document.getElementById('sound-actions-' + editing.id)
            ?? document.querySelector<HTMLElement>('.library-filters input')
          opener?.focus({ preventScroll: true })
        }))
      }
    }} notify={notify}/>}
    {batch && <Dialog title="Editar etiquetas de la selección" close={() => setBatch(undefined)}>
      <form onSubmit={event => {
        event.preventDefault()
        const newTags = normalizeTags(tagText)
        if (!newTags.length) return
        void db.sounds.where('id').anyOf(batch).modify(sound => {
          sound.tags = tagAction === 'add'
            ? [...new Set([...sound.tags, ...newTags])]
            : sound.tags.filter(tag => !newTags.includes(tag))
        }).then(() => { setBatch(undefined); notify('Etiquetas actualizadas.') }).catch(fail)
      }}>
        <div className="form-grid">
          <label className="wide">Acción<select aria-label="Acción" value={tagAction} onChange={event => setTagAction(event.target.value === 'remove' ? 'remove' : 'add')}>
            <option value="add">Añadir etiquetas</option><option value="remove">Quitar etiquetas</option>
          </select></label>
          <label className="wide">Etiquetas<input required maxLength={4096} autoFocus placeholder="Separadas por comas" value={tagText} onChange={event => setTagText(event.target.value)}/></label>
        </div>
        <div className="dialog-actions"><button type="button" className="btn secondary" onClick={() => setBatch(undefined)}>Cancelar</button><button className="btn primary">Aplicar</button></div>
      </form>
    </Dialog>}
    {prompt && <ConfirmDialog question={prompt.options} resolve={answer => { setPrompt(undefined); prompt.resolve(answer) }}/>}
  </div>
}
