import { useState, type CSSProperties } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, SortableContext, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { AudioLines, Clock3, GripVertical, LayoutGrid, Pencil, Play, Search, Square, Star, StarOff, TrendingUp } from 'lucide-react'
import { formatDockDuration, type Preferences, type Sound } from '../model.ts'
import { playbackInput, type PlaybackInput } from '../audio/diagnostics.ts'
import { type DockPanel } from '../dock-panels.ts'
import { DockPanels, type ChangePanels } from './DockPanels.tsx'

interface Props {
  sounds: Sound[]
  active: ReadonlySet<string>
  play: (sound: Sound, input?: PlaybackInput) => void
  edit: (sound: Sound) => void
  unfavorite: (sound: Sound) => void
  reorder: (ids: string[]) => void
  panels: DockPanel[]
  keyboardPanel?: string
  toggleKeyboardPanel: (id: string) => void
  changePanels: ChangePanels
  mode: Preferences['mode']
  openPlaybackSettings: () => void
}

function Pad({ sound, active, play, edit, unfavorite, sortable }: {
  sound: Sound; active: boolean; play: (input?: PlaybackInput) => void; edit: () => void; unfavorite: () => void; sortable: boolean
}) {
  const order = useSortable({ id: sound.id, disabled: !sortable, attributes: { roleDescription: 'pad ordenable' } })
  const style = {
    '--pad': sound.color, transform: CSS.Transform.toString(order.transform), transition: order.transition,
    zIndex: order.isDragging ? 5 : undefined,
  } as CSSProperties
  return <article className={'pad ' + (active ? 'pad-active' : '')} ref={order.setNodeRef} style={style}>
    <button className="pad-play" data-playback-trigger aria-label={`Reproducir ${sound.name}`} onClick={event => play(playbackInput(event.nativeEvent))}>
      <span className="pad-face">{sound.emoji || <AudioLines size={21}/>}</span>
      <strong title={sound.name}>{sound.name}</strong>
      <span className="pad-meta"><span>{active ? <Square size={10} fill="currentColor"/> : <Play size={10} fill="currentColor"/>}{formatDockDuration(sound.duration)}</span>
        {sound.shortcut && <kbd>{sound.shortcut.toUpperCase()}</kbd>}</span>
    </button>
    <div className="pad-actions">
      <button className="icon-btn" aria-label={`Editar ${sound.name}`} title="Editar sonido" onClick={edit}><Pencil size={13}/></button>
      {sound.favorite && <button className="icon-btn" aria-label={`Quitar ${sound.name} de favoritos`} title="Quitar de favoritos" onClick={unfavorite}><StarOff size={13}/></button>}
      {sortable && <button className="icon-btn grip" {...order.attributes} {...order.listeners} ref={order.setActivatorNodeRef}
        aria-label={`Mover ${sound.name}`} title="Arrastrar para ordenar"><GripVertical size={15}/></button>}
    </div>
  </article>
}

const tabs = [
  { id: 'favorites', name: 'Mis favoritos', icon: Star },
  { id: 'popular', name: 'Más usados', icon: TrendingUp },
  { id: 'recent', name: 'Recientes', icon: Clock3 },
] as const
type Tab = typeof tabs[number]['id']

export function Dock(props: Props) {
  const [tab, setTab] = useState<Tab>('favorites')
  const [query, setQuery] = useState('')
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const favorites = props.sounds.filter(sound => sound.favorite).sort((a, b) => a.order - b.order)
  const listing = tab === 'favorites' ? favorites
    : tab === 'popular' ? props.sounds.filter(sound => sound.plays > 0).sort((a, b) => b.plays - a.plays || (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0)).slice(0, 30)
    : props.sounds.filter(sound => sound.lastPlayed !== null).sort((a, b) => b.lastPlayed! - a.lastPlayed!)
  const search = query.trim().toLocaleLowerCase('es')
  const filtered = listing.filter(sound => [sound.name, ...sound.tags].some(value => value.toLocaleLowerCase('es').includes(search)))
  const sortable = tab === 'favorites' && !search

  function drop({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id || !sortable) return
    const ids = favorites.map(sound => sound.id)
    const from = ids.indexOf(String(active.id))
    const to = ids.indexOf(String(over.id))
    if (from >= 0 && to >= 0) props.reorder(arrayMove(ids, from, to))
  }

  return <section aria-labelledby="pads-heading">
    <DockPanels panels={props.panels} sounds={props.sounds} active={props.active} play={props.play}
      keyboardPanel={props.keyboardPanel} toggleKeyboardPanel={props.toggleKeyboardPanel}
      changePanels={props.changePanels} mode={props.mode} openPlaybackSettings={props.openPlaybackSettings}/>
    <details className="dock-views">
      <summary>Vistas de favoritos, más usados y recientes</summary>
    <div className="dock-board">
      <div className="dock-toolbar">
        <div className="segmented" role="group" aria-label="Vistas de la Mesa de Pads">
          {tabs.map(({ id, name, icon: Icon }) => <button key={id} className={id === tab ? 'selected' : ''} aria-pressed={id === tab} onClick={() => setTab(id)}>
            <Icon size={16}/> {name} {id === tab && <span className="count">{listing.length}</span>}
          </button>)}
        </div>
        <label className="search"><Search size={17}/><input type="search" aria-label="Buscar en la Mesa de Pads" placeholder="Buscar sonido…" value={query} onChange={event => setQuery(event.target.value)}/></label>
      </div>
      {filtered.length ? <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={drop} accessibility={{
        screenReaderInstructions: { draggable: 'Pulsa espacio para comenzar a mover. Usa las flechas para cambiar de posición. Pulsa espacio para soltar o Escape para cancelar.' },
        announcements: {
          onDragStart: () => 'Sonido seleccionado para mover.',
          onDragOver: ({ over }) => over ? `Posición ${favorites.findIndex(sound => sound.id === over.id) + 1}.` : 'Fuera de la cuadrícula.',
          onDragEnd: ({ over }) => over ? 'Orden actualizado.' : 'Movimiento cancelado.',
          onDragCancel: () => 'Movimiento cancelado.',
        },
      }}>
        <SortableContext items={filtered.map(sound => sound.id)} strategy={rectSortingStrategy}>
          <div className="pad-grid">{filtered.map(sound => <Pad key={sound.id} sound={sound} active={props.active.has(sound.id)}
            play={input => props.play(sound, input)} edit={() => props.edit(sound)} unfavorite={() => props.unfavorite(sound)} sortable={sortable}/>)}</div>
        </SortableContext>
      </DndContext> : <div className="dock-empty">
        <div className="empty-icon">{search ? <Search size={24}/> : tab === 'favorites' ? <LayoutGrid size={25}/> : <Clock3 size={25}/>}</div>
        <h2>{search ? 'Sin coincidencias' : tab === 'favorites' ? 'Aún no tienes favoritos' : 'Aún no hay reproducciones'}</h2>
        <p>{search ? 'Prueba otro nombre o etiqueta.' : tab === 'favorites' ? 'Marca un sonido con la estrella en la biblioteca para fijarlo aquí.' : 'Reproduce un sonido para que aparezca en esta vista.'}</p>
      </div>}
    </div>
    {sortable && favorites.length > 1 && <div className="dock-foot"><span><GripVertical size={15}/> Arrastra desde el asa para ordenar</span></div>}
    </details>
  </section>
}
