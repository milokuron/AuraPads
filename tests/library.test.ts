import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { validateManifest } from '../src/backup/manifest.ts'
import { isLibrarySort, sortLibrary } from '../src/library-state.ts'
import { defaults, formatDockDuration, type Sound } from '../src/model.ts'
import { defaultPanelColor, insertRelative, panelSounds, setPanelSort, setPanelSoundKey, starterPanels, validDockPanels, type DockPanel } from '../src/dock-panels.ts'

test('ordena naturalmente y desempata sin modificar los favoritos', () => {
  const sounds = [
    { id: 'a', name: 'Efecto 10', createdAt: 3, plays: 4, duration: 2, favorite: true, order: 0 },
    { id: 'b', name: 'Efecto 2', createdAt: 2, plays: 6, duration: 1, favorite: true, order: 1 },
    { id: 'c', name: 'Efecto 3', createdAt: 1, plays: 4, duration: 3, order: 2 },
  ] as Sound[]
  assert.deepEqual(sortLibrary(sounds, 'nameAsc').map(sound => sound.id), ['b', 'c', 'a'])
  assert.deepEqual(sortLibrary(sounds, 'nameDesc').map(sound => sound.id), ['a', 'c', 'b'])
  assert.deepEqual(sortLibrary(sounds, 'most').map(sound => sound.id), ['b', 'a', 'c'])
  assert.deepEqual(sortLibrary(sounds, 'shortest').map(sound => sound.id), ['b', 'a', 'c'])
  assert.deepEqual(sounds.map(sound => [sound.id, sound.order]), [['a', 0], ['b', 1], ['c', 2]])
})

test('muestra duraciones cortas con coma decimal y evita presentar cero', () => {
  assert.equal(formatDockDuration(0.45), '0,45 s')
  assert.equal(formatDockDuration(0.001), '<0,01 s')
  assert.equal(formatDockDuration(1.2), '1,2 s')
  assert.equal(formatDockDuration(68), '01:08')
})

test('ordena por el primer número como en el dock y deja los nombres sin número al final', () => {
  const sounds = [
    { id: 'a', name: 'Alfa sin número' },
    { id: 'b', name: 'Beta 10' },
    { id: 'c', name: 'Zeta 2 entre 30 sonidos' },
    { id: 'd', name: 'Alfa 1' },
  ] as Sound[]
  assert.deepEqual(sortLibrary(sounds, 'number-asc').map(sound => sound.id), ['d', 'c', 'b', 'a'])
  assert.deepEqual(sortLibrary(sounds, 'number-desc').map(sound => sound.id), ['b', 'c', 'd', 'a'])
})

test('restaura preferencias con o sin criterio de orden', () => {
  const base = { format: 'milokusion', version: 1, sounds: [], drafts: [] }
  assert.equal(validateManifest({ ...base, preferences: defaults }).preferences.librarySort, undefined)
  assert.equal(validateManifest({ ...base, preferences: { ...defaults, librarySort: 'nameAsc' } }).preferences.librarySort, 'nameAsc')
  assert.equal(validateManifest({ ...base, preferences: { ...defaults, librarySort: 'number-desc' } }).preferences.librarySort, 'number-desc')
  assert.equal(isLibrarySort('constructor'), false)
  assert.throws(() => validateManifest({ ...base, preferences: { ...defaults, librarySort: 'otro' } }))
})

test('el orden manual parte del orden visible, conserva teclas y añade un pad nuevo al final', () => {
  const sounds = [
    { id: 'a', name: 'Alfa 1', tags: ['Mesa'] },
    { id: 'b', name: 'Beta 3', tags: ['Mesa'] },
    { id: 'c', name: 'Centro 2', tags: ['Mesa'] },
  ] as Sound[]
  const panel: DockPanel = {
    id: 'mesa', tag: 'Mesa', sort: 'number-desc', width: 'compact', shortcut: '',
    keys: [{ soundId: 'a', key: '1' }, { soundId: 'b', key: '2' }],
  }
  let manual = setPanelSort(panel, 'manual', sounds)
  assert.deepEqual(manual.manualOrder, ['b', 'a'])
  manual = { ...manual, manualOrder: insertRelative(manual.manualOrder!, 'a', 'b', false) }
  assert.deepEqual(manual.keys, panel.keys)
  manual = setPanelSort(manual, 'az', sounds)
  manual = setPanelSoundKey(manual, 'c', '3')
  manual = setPanelSort(manual, 'manual', sounds)
  assert.deepEqual(manual.manualOrder, ['a', 'b', 'c'])
  assert.deepEqual(panelSounds(sounds, manual).map(sound => sound.id), ['a', 'b', 'c'])
  assert.equal(setPanelSoundKey(manual, 'c', '1'), manual)
  assert.equal(validDockPanels([panel]), true)
  assert.equal(validDockPanels([{ ...manual, manualOrder: ['a', 'a'] }]), false)
  assert.equal(validDockPanels([{ ...manual, manualOrder: ['desconocido'] }]), false)
  const backup = { format: 'milokusion', version: 1, sounds: [], drafts: [], preferences: { ...defaults, dockPanels: [manual] } }
  assert.deepEqual(validateManifest(backup).preferences.dockPanels, [manual])
})

test('el respaldo conserva el color de la mesa y admite paneles anteriores sin color', () => {
  const [previous] = starterPanels
  const colored: DockPanel = { ...previous, id: 'signals', color: 'silver' }
  const backup = { format: 'milokusion', version: 1, sounds: [], drafts: [], preferences: { ...defaults, dockPanels: [previous, colored], auroraPattern: 'warm' } }
  assert.equal(previous.color ?? defaultPanelColor, 'turquoise')
  assert.deepEqual(validateManifest(backup).preferences.dockPanels, [previous, colored])
  assert.equal(validateManifest(backup).preferences.auroraPattern, 'warm')
  assert.throws(() => validateManifest({ ...backup, preferences: { ...backup.preferences, auroraPattern: 'otro' } }))
  assert.equal(validDockPanels([{ ...colored, color: 'unknown' }]), false)
})

test('una inserción conserva el orden cuando el destino se invalida o no cambia la posición', () => {
  const panels = ['a', 'b', 'c', 'd']
  assert.deepEqual(insertRelative(panels, 'b', 'd', true), ['a', 'c', 'd', 'b'])
  assert.deepEqual(insertRelative(panels, 'd', 'a', false), ['d', 'a', 'b', 'c'])
  assert.equal(insertRelative(panels, 'b', 'a', true), panels)
  assert.equal(insertRelative(panels, 'b', 'missing', false), panels)
})
