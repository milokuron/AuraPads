import { useLayoutEffect, useMemo, useState, type CSSProperties } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Selector } from '@astryxdesign/core/Selector'
import { TextInput } from '@astryxdesign/core/TextInput'
import { ArrowDown, ArrowUp, AudioLines, Check, ChevronDown, Copy, Ellipsis, FileAudio, FileVideo, FolderOpen, Pencil, Play, Scissors, Search, Square, Star, StarOff, Tags, Trash2, Upload, Download } from 'lucide-react'
import { countSoundTags, formatTime, type Sound } from '../model.ts'
import { DropdownMenu, type DropdownMenuOption } from '@astryxdesign/core/DropdownMenu'
import { playbackInput, type PlaybackInput } from '../audio/diagnostics.ts'
import { librarySortOptions, sortLibrary, type LibrarySort, type LibraryViewState } from '../library-state.ts'

const soundTypes = [
  { value: 'all', label: 'Todos los sonidos' },
  { value: 'original', label: 'Originales' },
  { value: 'clip', label: 'Fragmentos' },
] satisfies { value: LibraryViewState['kind']; label: string }[]

export interface LibraryActions {
  togglePlayback: (sound: Sound, input?: PlaybackInput) => void
  edit: (sound: Sound) => void
  cut: (sound: Sound) => void
  duplicate: (sound: Sound) => void
  favorite: (ids: string[], value: boolean) => void
  tags: (ids: string[]) => void
  remove: (ids: string[]) => void
  export: (sounds: Sound[], zip: boolean) => void
  importFiles: () => void
}

const date = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric' })
const nameOrders = ['nameAsc', 'nameDesc', 'number-asc', 'number-desc'] as const
const headerMenus = { name: 'Ordenar por sonido', tag: 'Filtrar por etiqueta', favorites: 'Filtrar por favoritos' }
type HeaderMenu = keyof typeof headerMenus

function SortHeader({ label, sort, first, second, setSort }: {
  label: string; sort: LibrarySort; first: LibrarySort; second: LibrarySort; setSort: (sort: LibrarySort) => void
}) {
  const current = sort === first || sort === second
  const next = sort === first ? second : first
  const Icon = sort === first ? (first === 'oldest' ? ArrowUp : ArrowDown) :
    sort === second ? (first === 'oldest' ? ArrowDown : ArrowUp) : ChevronDown
  const instruction = `${label} · ${current ? librarySortOptions[sort] + '. Cambiar a ' : 'Ordenar por '}${librarySortOptions[next]}`
  return <button className="library-header-control" data-active={current} title={instruction}
    aria-label={instruction} onClick={() => setSort(next)}>{label}<Icon size={14} aria-hidden="true"/></button>
}

export function Library({ sounds, active, actions, view, sort, setSort, importDisabled }: {
  sounds: Sound[]; active: ReadonlySet<string>; actions: LibraryActions
  view: LibraryViewState; sort: LibrarySort; setSort: (sort: LibrarySort) => void
  importDisabled: boolean
}) {
  const [search, setSearch] = useState(view.search)
  const [kind, setKind] = useState(view.kind)
  const [tag, setTag] = useState(view.tag)
  const [favoritesOnly, setFavoritesOnly] = useState(view.favoritesOnly)
  const [selected, setSelected] = useState<string[]>([])
  const { tags, tagCounts } = useMemo(() => {
    const tagCounts = countSoundTags(sounds)
    const tags = [...tagCounts.keys()].sort((a, b) => a.localeCompare(b, 'es'))
    return { tags, tagCounts }
  }, [sounds])
  const query = search.trim().toLocaleLowerCase('es')
  const filtered = useMemo(() => sortLibrary(sounds.filter(sound =>
    (kind === 'all' || sound.kind === kind)
    && (!favoritesOnly || sound.favorite)
    && (!tag || sound.tags.includes(tag))
    && [sound.name, sound.filename, ...sound.tags].some(field => field.toLocaleLowerCase('es').includes(query))), sort),
  [sounds, kind, favoritesOnly, tag, query, sort])
  const batch = filtered.filter(sound => selected.includes(sound.id))
  const batchIds = batch.map(sound => sound.id)
  const all = !!filtered.length && batch.length === filtered.length

  useLayoutEffect(() => {
    const saveScroll = () => { view.scroll = window.scrollY }
    window.scrollTo(0, view.scroll)
    saveScroll()
    window.addEventListener('scroll', saveScroll, { passive: true })
    return () => window.removeEventListener('scroll', saveScroll)
  }, [view])

  function choose(id: string, checked: boolean) {
    setSelected(items => checked ? [...items, id] : items.filter(item => item !== id))
  }

  function filterTag(value: string) {
    view.tag = value
    setTag(value)
  }

  function filterFavorites(value: boolean) {
    view.favoritesOnly = value
    setFavoritesOnly(value)
  }

  function headerMenu(kind: HeaderMenu, label: string, active: boolean, description = headerMenus[kind]) {
    const items: Record<HeaderMenu, DropdownMenuOption[]> = {
      name: nameOrders.map(order => ({
        label: librarySortOptions[order], endContent: sort === order ? <Check size={15}/> : undefined,
        onClick: () => setSort(order),
      })),
      tag: ['', ...tags].map(value => ({
        label: value ? `${value} (${tagCounts.get(value)})` : 'Todas las etiquetas',
        endContent: tag === value ? <Check size={15}/> : undefined, onClick: () => filterTag(value),
      })),
      favorites: [false, true].map(value => ({
        label: value ? 'Solo favoritos' : 'Todos los resultados',
        endContent: favoritesOnly === value ? <Check size={15}/> : undefined, onClick: () => filterFavorites(value),
      })),
    }
    return <DropdownMenu items={items[kind]} button={{ label, 'aria-label': description,
      className: `library-header-control${active ? ' is-active' : ''}`, size: 'sm', variant: 'ghost' }}/>
  }
  return <section>
    <div className="page-head">
      <div><h1>Biblioteca</h1><p>Organiza tus archivos originales y los fragmentos que creaste.</p></div>
      <div className="library-head-actions">
        <span className="page-count"><FolderOpen size={17} aria-hidden="true"/> {sounds.length} {sounds.length === 1 ? 'sonido' : 'sonidos'}</span>
        <Button label="Importar archivos" icon={<Upload size={17} aria-hidden="true"/>} variant="primary" className="nova-luminous-control"
          isDisabled={importDisabled} onClick={actions.importFiles}/>
      </div>
    </div>
    <div className="surface library">
      <div className="library-filters toolbar">
        <TextInput type="search" label="Buscar en la biblioteca" isLabelHidden placeholder="Buscar por nombre o etiqueta…"
          startIcon={<Search size={17} aria-hidden="true"/>} hasClear size="lg" containerClassName="library-query"
          value={search} onChange={value => { view.search = value; setSearch(value) }}/>
        <Selector label="Tipo de sonido" isLabelHidden options={soundTypes} size="lg" width="100%"
          containerClassName="library-kind" value={kind} onChange={value => {
          if (value === 'all' || value === 'original' || value === 'clip') { view.kind = value; setKind(value) }
        }}/>
      </div>
      {batch.length > 0 && <div className="batch toolbar" aria-label="Acciones por lotes">
        <strong>{batch.length} {batch.length === 1 ? 'seleccionado' : 'seleccionados'}</strong>
        <button className="btn secondary" onClick={() => actions.tags(batchIds)}><Tags size={15}/> Etiquetas</button>
        <button className="icon-btn" title="Añadir a favoritos" aria-label="Añadir seleccionados a favoritos" onClick={() => actions.favorite(batchIds, true)}><Star size={17}/></button>
        <button className="icon-btn" title="Quitar de favoritos" aria-label="Quitar seleccionados de favoritos" onClick={() => actions.favorite(batchIds, false)}><StarOff size={17}/></button>
        <button className="btn secondary" onClick={() => actions.export(batch, true)}><Download size={16}/> Exportar ZIP</button>
        <button className="icon-btn delete-btn" aria-label="Eliminar seleccionados" title="Eliminar seleccionados" onClick={() => actions.remove(batchIds)}><Trash2 size={17}/></button>
      </div>}
      {sounds.length > 0 &&
        <div className="library-cols"><input type="checkbox" aria-label="Seleccionar todos los resultados" checked={all} disabled={!filtered.length}
          ref={node => { if (node) node.indeterminate = batch.length > 0 && !all }} onChange={() => setSelected(all ? [] : filtered.map(sound => sound.id))}/>
          {headerMenu('name', 'Sonido', nameOrders.some(order => order === sort))}
          {headerMenu('tag', 'Etiquetas', !!tag, tag ? `Filtrar por etiqueta · ${tag}` : undefined)}
          <SortHeader label="Duración" sort={sort} first="longest" second="shortest" setSort={setSort}/>
          <SortHeader label="Fecha" sort={sort} first="oldest" second="newest" setSort={setSort}/>
          <SortHeader label="Usos" sort={sort} first="most" second="least" setSort={setSort}/>
          {headerMenu('favorites', 'Acciones', favoritesOnly, favoritesOnly ? 'Filtrar por favoritos · Solo favoritos' : undefined)}
        </div>
      }
      {filtered.length ?
        <ul className="sound-list">{filtered.map(sound => <li key={sound.id} className={'sound-row ' + (active.has(sound.id) ? 'sound-playing' : '')}>
          <input type="checkbox" aria-label={`Seleccionar ${sound.name}`} checked={selected.includes(sound.id)} onChange={event => choose(sound.id, event.target.checked)}/>
          <div className="sound-title">
            <button className="sound-play" data-playback-trigger style={{ '--pad': sound.color } as CSSProperties}
              aria-label={`${active.has(sound.id) ? 'Detener' : 'Reproducir'} ${sound.name}`}
              onClick={event => actions.togglePlayback(sound, playbackInput(event.nativeEvent))}>
              {active.has(sound.id) ? <Square size={13} fill="currentColor" aria-hidden="true"/> : <Play size={17} aria-hidden="true"/>}
            </button>
            <div className="sound-info">
              <strong title={sound.name}>{sound.emoji} {sound.name}</strong>
              <div className="sound-caption">
                {sound.kind === 'clip' ? <Scissors size={12}/> : sound.mime.startsWith('video/') ? <FileVideo size={13}/> : <FileAudio size={13}/>}
                <span title={sound.source?.name}>{sound.kind === 'clip' ? `De «${sound.source?.name ?? 'origen eliminado'}»` : 'Original'}</span>
              </div>
            </div>
          </div>
          <div className="row-tags">
            {sound.tags.length ? sound.tags.map(value => <button className="tag" key={value}
              title={`Filtrar por ${value}`} aria-label={`Filtrar por ${value}`} onClick={() => filterTag(value)}>{value}</button>) :
              <span title="Sin etiquetas">—</span>}
          </div>
          <span className="row-time">{formatTime(sound.duration, true)}</span>
          <time className="row-date" dateTime={new Date(sound.createdAt).toISOString()}>{date.format(sound.createdAt)}</time>
          <span className="row-plays">{sound.plays}</span>
          <div className="row-actions">
            <button className={'icon-btn ' + (sound.favorite ? 'highlight' : '')} title={sound.favorite ? 'Quitar de favoritos' : 'Añadir a favoritos'} aria-pressed={sound.favorite}
              aria-label={sound.favorite ? `Quitar ${sound.name} de favoritos` : `Añadir ${sound.name} a favoritos`} onClick={() => actions.favorite([sound.id], !sound.favorite)}><Star size={18} fill={sound.favorite ? 'currentColor' : 'none'}/></button>
            <button className="icon-btn" title="Recortar" aria-label={`Recortar ${sound.name}`} onClick={() => actions.cut(sound)}><Scissors size={18}/></button>
            <DropdownMenu hasChevron={false} button={{ id: `sound-actions-${sound.id}`, label: `Más acciones de ${sound.name}`, icon: <Ellipsis size={19}/>,
              isIconOnly: true, size: 'sm', variant: 'ghost' }} items={[
              { label: 'Editar', icon: <Pencil size={15}/>, onClick: () => actions.edit(sound) },
              { label: 'Duplicar', icon: <Copy size={15}/>, onClick: () => actions.duplicate(sound) },
              { label: 'Exportar WAV', icon: <Download size={15}/>, onClick: () => actions.export([sound], false) },
              { label: 'Eliminar', icon: <Trash2 size={15}/>, variant: 'destructive', onClick: () => actions.remove([sound.id]) },
            ]}/>
          </div>
        </li>)}</ul>
      : <div className="dock-empty library-empty">
        <div className="empty-icon">{sounds.length ? <Search size={25}/> : <AudioLines size={25}/>}</div>
        <h2>{sounds.length ? 'Sin coincidencias' : 'Tu biblioteca está vacía'}</h2>
        <p>{sounds.length ? 'Cambia la búsqueda o ajusta los filtros.' : 'Arrastra archivos de audio o video aquí para empezar.'}</p>
      </div>}
    </div>
  </section>
}
