import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { arrayMove } from '@dnd-kit/sortable'
import { ArrowLeft, ArrowRight, Keyboard, Menu, MoreHorizontal, Play, Plus, Search, Settings2, Square, Trash2 } from 'lucide-react'
import { defaultPanelColor, dockSorts, insertRelative, setPanelSort, setPanelSoundKey, panelColors, panelDigit, panelDigits, panelSoundKeys, panelSounds, panelTags, panelTitle, searchableText, type DockPanel } from '../dock-panels.ts'
import { countSoundTags, type Preferences, type Sound } from '../model.ts'
import { playbackInput, type PlaybackInput } from '../audio/diagnostics.ts'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Drawer, DrawerHeader } from '@astryxdesign/core/Drawer'
import { DropdownMenu, DropdownMenuItem, DropdownMenuSubMenu } from '@astryxdesign/core/DropdownMenu'
import { Selector } from '@astryxdesign/core/Selector'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { TextInput } from '@astryxdesign/core/TextInput'
import { QuickSearch } from '../components/QuickSearch.tsx'
import { InsertionGroup, useInsertionItem } from '../components/InsertionGroup.tsx'

export type ChangePanels = (change: (panels: DockPanel[]) => DockPanel[]) => void

interface Props {
  panels: DockPanel[]
  sounds: Sound[]
  active: ReadonlySet<string>
  keyboardPanel?: string
  toggleKeyboardPanel: (id: string) => void
  changePanels: ChangePanels
  play: (sound: Sound, input?: PlaybackInput) => void
  mode: Preferences['mode']
  openPlaybackSettings: () => void
}

function PanelSoundKeys({ panel, items, sounds, keys, assignSoundKey }: {
  panel: DockPanel; items: Sound[]; sounds: Sound[]; keys: Map<string, string>
  assignSoundKey: (soundId: string, key: string) => void
}) {
  const [query, setQuery] = useState('')
  const [capturing, setCapturing] = useState<string>()
  const [feedback, setFeedback] = useState('')
  const search = searchableText(query.trim())
  const filtered = items.filter(sound => searchableText(sound.name).includes(search))
  const visibleIds = new Set(items.map(sound => sound.id))
  const outside = sounds.filter(sound => keys.has(sound.id) && !visibleIds.has(sound.id))
  const keyOwners = new Map(panel.keys.map(binding => [binding.key, binding.soundId]))
  const names = new Map(sounds.map(sound => [sound.id, sound.name]))
  const direction = panel.sort === 'za' || panel.sort === 'number-desc' ? 'descending' : 'ascending'

  function capture(event: KeyboardEvent<HTMLButtonElement>, sound: Sound) {
    if (capturing !== sound.id || event.nativeEvent.isComposing) return
    if (event.key === 'Tab') return
    event.preventDefault()
    event.stopPropagation()
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Escape') {
      setCapturing(undefined)
      setFeedback('')
      return
    }
    const key = event.key.toLowerCase()
    if (!panelSoundKeys.includes(key)) return
    const owner = keyOwners.get(key)
    if (owner && owner !== sound.id) {
      setFeedback(`La tecla ${key.toUpperCase()} ya está asignada a ${names.get(owner) ?? 'otro sonido'}.`)
      return
    }
    assignSoundKey(sound.id, key)
    setCapturing(undefined)
    setFeedback('')
  }

  function rows(list: Sound[]) {
    return list.map(sound => <tr key={sound.id}>
      <th scope="row">{sound.name}</th>
      <td><div className="panel-key-controls"><select aria-label={`Tecla de ${sound.name}`} value={keys.get(sound.id) ?? ''}
        onChange={event => assignSoundKey(sound.id, event.target.value)}>
        <option value="">Sin tecla</option>
        {panelSoundKeys.map(key => <option key={key} value={key}
          disabled={keyOwners.has(key) && keyOwners.get(key) !== sound.id}>{key.toUpperCase()}</option>)}
      </select>
        <Button label={capturing === sound.id ? 'Pulsa una tecla' : 'Capturar'} type="button"
          aria-label={`Capturar tecla para ${sound.name}`} icon={<Keyboard size={16}/>} size="sm" variant="secondary"
          aria-pressed={capturing === sound.id}
          onClick={() => { setFeedback(''); setCapturing(capturing === sound.id ? undefined : sound.id) }}
          onBlur={() => setCapturing(undefined)}
          onKeyDown={event => capture(event, sound)}/>
      </div></td>
    </tr>)
  }

  return <>
    <TextInput label="Filtrar sonidos de Atajos" width="100%" startIcon={<Search size={16}/>} hasClear
      placeholder="Filtrar por nombre…" value={query} onChange={setQuery}/>
    {capturing && <p className="hint" role="status">Pulsa una letra o un número. Escape cancela.</p>}
    {feedback && <div role="alert"><Banner status="warning" title={feedback}/></div>}
    <div className="panel-shortcut-scroll">
      <table className="panel-shortcut-table" aria-label="Atajos de los sonidos del panel">
        <thead><tr>
          <th scope="col" aria-sort={panel.sort === 'manual' ? 'other' : direction}>Sonido</th>
          <th scope="col">Tecla</th>
        </tr></thead>
        <tbody>{filtered.length ? rows(filtered) : <tr><td colSpan={2}>
          {items.length ? 'Sin coincidencias' : 'Este panel aún no tiene sonidos.'}
        </td></tr>}</tbody>
      </table>
    </div>
    {!!outside.length && <details className="panel-shortcuts-outside">
      <summary>Atajos fuera del panel ({outside.length})</summary>
      <div className="panel-shortcut-scroll">
        <table className="panel-shortcut-table" aria-label="Atajos fuera del panel">
          <thead><tr><th scope="col">Sonido</th><th scope="col">Tecla</th></tr></thead>
          <tbody>{rows(outside)}</tbody>
        </table>
      </div>
    </details>}
  </>
}

export function DockPanels({ panels, sounds, active, keyboardPanel, toggleKeyboardPanel, changePanels, play, mode, openPlaybackSettings }: Props) {
  const { tags, tagCounts, favoriteCount } = useMemo(() => ({
    tags: panelTags(sounds),
    tagCounts: countSoundTags(sounds),
    favoriteCount: sounds.filter(sound => sound.favorite).length,
  }), [sounds])
  function move(id: string, step: number) {
    changePanels(current => {
      const from = current.findIndex(panel => panel.id === id)
      const to = from + step
      return from < 0 || !current[to] ? current : arrayMove(current, from, to)
    })
  }

  function drop(id: string, target: string, after: boolean) {
    changePanels(current => {
      const ids = current.map(panel => panel.id)
      const ordered = insertRelative(ids, id, target, after)
      const byId = new Map(current.map(panel => [panel.id, panel]))
      return ordered === ids ? current : ordered.map(panelId => byId.get(panelId)!)
    })
  }
  function add() {
    const id = crypto.randomUUID()
    changePanels(current => [...current, {
      id, tag: tags.find(tag => !current.some(panel => panel.tag === tag)) ?? tags[0] ?? null,
      sort: 'az', width: 'compact', shortcut: '', keys: [],
    }])
  }

  return <>
    <div className="nova-hero">
      <div>
        <h1 id="pads-heading" className="pads-heading">Mesa de Pads</h1>
        <button type="button" className="nova-mode-status" data-playback-mode={mode} onClick={openPlaybackSettings}
          title="Abrir Configuración de reproducción">Modo {mode === 'layered' ? 'Superpuesto' : 'Exclusivo'}</button>
      </div>
      <div className="nova-operation" role="group" aria-label="Operación de pads">
        <QuickSearch sounds={sounds} play={play}/>
        <Button label="Añadir panel" icon={<Plus size={17}/>} variant="primary" className="nova-luminous-control" onClick={add}/>
      </div>
    </div>
    <InsertionGroup ids={panels.map(panel => panel.id)} move={drop} previewIcon={<Menu size={16}/>}
      describe={id => {
        const panel = panels.find(item => item.id === id)
        return panel ? panelTitle(panel) : 'Mesa'
      }}>
    <div className="dock-panel-grid">
      {panels.map((panel, index) => {
        const patch = (change: (current: DockPanel) => DockPanel) =>
          changePanels(current => current.map(item => item.id === panel.id ? change(item) : item))
        return <Panel key={panel.id} panel={panel} sounds={sounds} tags={tags} tagCounts={tagCounts} favoriteCount={favoriteCount} panels={panels}
          active={active} keyboard={keyboardPanel === panel.id} play={play} patch={patch}
          toggleKeyboard={() => toggleKeyboardPanel(panel.id)}
          move={step => move(panel.id, step)} canMoveLeft={index > 0} canMoveRight={index < panels.length - 1}
          remove={() => changePanels(current => current.filter(item => item.id !== panel.id))}/>
      })}
    </div>
    </InsertionGroup>
    {!panels.length && <p className="hint">Añade un panel para tener una etiqueta o tus favoritos a mano.</p>}
  </>
}

function Panel({ panel, sounds, tags, tagCounts, favoriteCount, panels, active, keyboard, toggleKeyboard, play, patch, move, canMoveLeft, canMoveRight, remove }: {
  panel: DockPanel; sounds: Sound[]; tags: string[]; tagCounts: ReadonlyMap<string, number>;
  favoriteCount: number; panels: DockPanel[]; active: ReadonlySet<string>;
  keyboard: boolean; toggleKeyboard: () => void; play: Props['play']; patch: (change: (current: DockPanel) => DockPanel) => void;
  move: (step: number) => void; canMoveLeft: boolean; canMoveRight: boolean; remove: () => void;
}) {
  const [shortcutError, setShortcutError] = useState('')
  const [section, setSection] = useState<'mesa' | 'atajos'>()
  const panelTabId = useId()
  const menu = useRef<HTMLButtonElement>(null)
  function open(section: 'mesa' | 'atajos') {
    setShortcutError('')
    setSection(section)
  }
  function close() {
    setSection(undefined)
    requestAnimationFrame(() => menu.current?.focus({ preventScroll: true }))
  }
  const order = useInsertionItem(panel.id, panels.length < 2)
  const title = panelTitle(panel)
  const color = panel.color ?? defaultPanelColor
  const items = panelSounds(sounds, panel)
  const keys = new Map(panel.keys.map(binding => [binding.soundId, binding.key]))
  const visiblePads = items.flatMap(sound => {
    const key = keys.get(sound.id)
    return key ? [{ sound, key: key.toUpperCase() }] : []
  })
  const panelTags = panel.tag !== null && !tags.includes(panel.tag) ? [...tags, panel.tag] : tags
  const assignedDigits = new Set(panels.filter(item => item.id !== panel.id).map(item => item.shortcut))

  function assignDigit(digit: string) {
    if (digit && assignedDigits.has(digit)) {
      setShortcutError('Esa combinación ya está asignada a otro panel.')
      return
    }
    setShortcutError('')
    patch(item => ({ ...item, shortcut: digit }))
  }

  function assignSoundKey(soundId: string, key: string) {
    patch(item => setPanelSoundKey(item, soundId, key))
  }

  function setSort(value: string) {
    const sort = dockSorts.find(([id]) => id === value)?.[0]
    if (sort) patch(item => setPanelSort(item, sort, sounds))
  }

  return <section ref={order.setNodeRef} id={'dock-panel-' + panel.id} className="sound-panel" data-width={panel.width}
    data-dragging={order.isDragging} data-color={color}
    data-insert={order.insertion} data-insert-side={order.insertionSide}
    data-keyboard={keyboard} aria-labelledby={'dock-title-' + panel.id}>
    <header className="sound-panel-heading">
      <button className="icon-btn grip sound-panel-grip" {...order.attributes} {...order.listeners} ref={order.setActivatorNodeRef}
        disabled={panels.length < 2} aria-label={'Mover panel ' + title} title="Arrastrar para mover el panel"><Menu size={17} aria-hidden="true"/></button>
      <h2 id={'dock-title-' + panel.id}>{title}</h2>
      <button className="panel-key-toggle nova-luminous-control" type="button" aria-label={'Atajos de ' + title} aria-pressed={keyboard}
        aria-keyshortcuts={panel.shortcut ? 'Shift+' + panel.shortcut : undefined}
        title={keyboard ? 'Desactivar atajos del panel' : 'Activar atajos del panel'} onClick={toggleKeyboard}>
        {panel.shortcut ? <kbd>Mayús+{panel.shortcut}</kbd> : <Keyboard size={17} aria-hidden="true"/>}
      </button>
      <DropdownMenu button={{ label: 'Menú de ' + title, icon: <MoreHorizontal size={19}/>, isIconOnly: true,
        className: 'nova-luminous-control', variant: 'secondary', ref: menu }} hasChevron={false}>
        <DropdownMenuItem label="Configurar mesa" icon={<Settings2 size={16}/>} onClick={() => open('mesa')}/>
        <DropdownMenuItem label="Atajos" icon={<Keyboard size={16}/>} onClick={() => open('atajos')}/>
        <DropdownMenuSubMenu label="Mover" icon={<ArrowRight size={16}/>} presentation="drill-in">
          <DropdownMenuItem label="Hacia el inicio" icon={<ArrowLeft size={16}/>} isDisabled={!canMoveLeft} onClick={() => move(-1)}/>
          <DropdownMenuItem label="Hacia el final" icon={<ArrowRight size={16}/>} isDisabled={!canMoveRight} onClick={() => move(1)}/>
        </DropdownMenuSubMenu>
        <DropdownMenuItem label="Quitar panel" icon={<Trash2 size={16}/>} onClick={remove}/>
      </DropdownMenu>
    </header>
    {section && <Drawer isOpen label={'Configurar ' + title} onOpenChange={opened => { if (!opened) close() }}
      onKeyDown={event => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return
        const control = event.target instanceof Element ? event.target : null
        if (control?.closest('[role="listbox"], [role="option"], [role="combobox"][aria-expanded="true"]')) return
        event.preventDefault()
        event.stopPropagation()
        close()
      }}
      side="end" width="min(510px, 100vw)" hasScrim={false} className="nova-drawer">
      <DrawerHeader title={'Configurar ' + title} onOpenChange={close}/>
      <div className="nova-drawer-body">
        <TabList role="tablist" aria-label="Secciones de la mesa" value={section}
          onChange={next => setSection(next === 'atajos' ? 'atajos' : 'mesa')} layout="fill">
          <Tab value="mesa" label="Mesa" panelId={panelTabId} icon={<Settings2 size={15}/>}/>
          <Tab value="atajos" label="Atajos" panelId={panelTabId} icon={<Keyboard size={15}/>}/>
        </TabList>
        <div id={panelTabId} role="tabpanel" aria-label={section === 'mesa' ? 'Mesa' : 'Atajos'} className="nova-drawer-section">
          {section === 'mesa' ? <div className="sound-panel-fields">
            <div className="panel-config-full"><Selector label="Etiqueta" width="100%" value={panel.tag ?? ''} onChange={value => {
              patch(item => ({ ...item, tag: value || null }))
            }} options={[{ value: '', label: `Favoritos (${favoriteCount})` }, ...panelTags.map(tag => ({
              value: tag, label: `${tag === 'Favoritos' ? 'Etiqueta: ' + tag : tag} (${tagCounts.get(tag) ?? 0})`,
            }))]}/></div>
            <Selector label="Orden" width="100%" value={panel.sort} onChange={setSort}
              options={dockSorts.map(([value, label]) => ({ value, label }))}/>
            <Selector label="Ancho" width="100%" value={panel.width}
              onChange={value => patch(item => ({ ...item, width: value === 'wide' ? 'wide' : 'compact' }))}
              options={[{ value: 'compact', label: 'Compacto' }, { value: 'wide', label: 'Doble' }]}/>
            <div className="panel-config-full"><Selector label="Color" width="100%" value={color} onChange={value => {
              const option = panelColors.find(([id]) => id === value)
              if (option) patch(item => ({ ...item, color: option[0] }))
            }} options={panelColors.map(([value, label]) => ({ value, label }))}/></div>
          </div> : <>
            <label className="nova-panel-digit">Atajo del panel<select value={panel.shortcut} onChange={event => assignDigit(event.target.value)}
              onKeyDown={event => {
                const digit = panelDigit(event)
                if (!digit || event.altKey || event.ctrlKey || event.metaKey) return
                event.preventDefault()
                assignDigit(digit)
              }}>
              <option value="">Sin atajo</option>
              {panelDigits.map(digit => <option key={digit} value={digit} disabled={assignedDigits.has(digit)}>
                Mayús + {digit}{assignedDigits.has(digit) ? ' · ocupado' : ''}
              </option>)}
            </select></label>
            {shortcutError && <div role="alert"><Banner status="warning" title={shortcutError}/></div>}
            <PanelSoundKeys panel={panel} items={items} sounds={sounds} keys={keys} assignSoundKey={assignSoundKey}/>
          </>}
        </div>
      </div>
    </Drawer>}
    {panel.sort === 'manual' ? <InsertionGroup ids={visiblePads.map(({ sound }) => sound.id)}
      describe={id => sounds.find(sound => sound.id === id)?.name ?? 'Pad'}
      move={(id, target, after) => patch(item => {
        if (item.sort !== 'manual') return item
        const ids = [...new Set([...(item.manualOrder ?? []), ...item.keys.map(binding => binding.soundId)])]
        const manualOrder = insertRelative(ids, id, target, after)
        return ids === manualOrder ? item : { ...item, manualOrder }
      })}>
      <div className="sound-panel-pads">
        {visiblePads.map(pad => <SortablePad key={pad.sound.id} pad={pad} active={active} keyboard={keyboard} play={play}
          disabled={visiblePads.length < 2}/>)}
      </div>
    </InsertionGroup> : <div className="sound-panel-pads">
      {visiblePads.map(pad => <PadButton key={pad.sound.id} pad={pad} active={active} keyboard={keyboard} play={play}/>)}
    </div>}
    {items.length > 0 && visiblePads.length === 0 &&
      <p className="hint">Asigna una tecla en «Menú de la mesa → Atajos» para mostrar el sonido aquí.</p>}
    {!items.length && <p className="hint">{panel.tag === null ? 'Marca sonidos como favoritos en la Biblioteca.' : 'Aún no hay sonidos con esta etiqueta.'}</p>}
  </section>
}

type PadProps = { pad: { sound: Sound; key: string }; active: ReadonlySet<string>; keyboard: boolean; play: Props['play'] }

function PadButton({ pad: { sound, key }, active, keyboard, play }: PadProps) {
  return <button className="sound-panel-pad" data-playback-trigger
    data-playing={active.has(sound.id)} style={{ '--sound-color': sound.color } as CSSProperties}
    aria-label={'Reproducir ' + sound.name} aria-description={'Tecla del panel ' + key}
    aria-keyshortcuts={keyboard ? key : undefined} title={sound.name} onClick={event => play(sound, playbackInput(event.nativeEvent))}>
    {active.has(sound.id) ? <Square size={12} aria-hidden="true"/> : <Play size={12} aria-hidden="true"/>}
    <span>{sound.emoji && sound.emoji + ' '}{sound.name}</span>
    <kbd>{key}</kbd>
  </button>
}

function SortablePad({ disabled, ...props }: PadProps & { disabled: boolean }) {
  const order = useInsertionItem(props.pad.sound.id, disabled)
  const label = 'Mover pad ' + props.pad.sound.name
  return <div ref={order.setNodeRef} className="sortable-sound-pad" data-dragging={order.isDragging}
    data-insert={order.insertion} data-insert-side={order.insertionSide}>
    <PadButton {...props}/>
    <button type="button" className="grip pad-order-grip" {...order.attributes} {...order.listeners}
      ref={order.setActivatorNodeRef} disabled={disabled} aria-label={label} title={label}/>
  </div>
}
