import { type Draft, type Preferences, type RegionDraft, type Sound } from '../model.ts'
import { frameRange } from '../audio/wav.ts'
import { isLibrarySort } from '../library-state.ts'
import { validDockPanels } from '../dock-panels.ts'
import { isAuroraPattern } from '../aurora.ts'

export const MAX_ENTRY = 512 * 1024 ** 2
export const MAX_ARCHIVE = 2 * 1024 ** 3
export const MAX_MANIFEST = 8 * 1024 ** 2
export const MAX_SOUNDS = 10000

export interface Manifest {
  format: 'milokusion'
  version: 1
  sounds: Sound[]
  preferences: Preferences
  drafts: Draft[]
}

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const string = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max
const id = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z\d-]{1,90}$/i.test(value)
const color = (value: unknown) => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
const number = (value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
const integer = (value: unknown, min: number, max?: number) => number(value, min, max) && Number.isSafeInteger(value)
const boolean = (value: unknown) => typeof value === 'boolean'
const shortcut = (value: unknown) => typeof value === 'string' && /^(?:[a-z0-9])?$/.test(value)

function validSound(value: unknown): value is Sound {
  if (!object(value) || !id(value.id) || !string(value.name, 500) || !value.name.trim()
      || !string(value.emoji, 32) || !color(value.color)
      || !Array.isArray(value.tags) || !value.tags.every(tag => string(tag, 4096) && tag.trim())
      || !number(value.duration, Number.MIN_VALUE)
      || !integer(value.createdAt, 0, 8.64e15) || !boolean(value.favorite) || !integer(value.order, 0)
      || !integer(value.plays, 0) || !(value.lastPlayed === null || integer(value.lastPlayed, 0, 8.64e15))
      || !number(value.volume, 0, 1) || !shortcut(value.shortcut)
      || !string(value.filename, 500) || !string(value.mime, 200) || !integer(value.size, 1, MAX_ENTRY)
      || typeof value.hash !== 'string' || !/^[a-f0-9]{64}$/.test(value.hash)
      || !string(value.url, 2048) || !string(value.notes, 8192)) return false
  if (value.kind === 'original') return value.source === undefined
  const source = value.source
  return value.kind === 'clip' && object(source) && id(source.id) && source.id !== value.id
    && string(source.name, 500) && number(source.start, 0) && number(source.end, 0)
    && source.end > source.start
}

function validPreferences(value: unknown): value is Preferences {
  return object(value) && value.id === 'settings' && number(value.volume, 0, 1)
    && (value.mode === 'exclusive' || value.mode === 'layered')
    && (value.repeat === 'restart' || value.repeat === 'stop' || value.repeat === 'layer')
    && integer(value.fadeMs, 0, 1000)
    && (value.librarySort === undefined || isLibrarySort(value.librarySort))
    && (value.auroraPattern === undefined || isAuroraPattern(value.auroraPattern))
    && (value.dockPanels === undefined || validDockPanels(value.dockPanels))
}

function validRegion(value: unknown, parent: Sound): value is RegionDraft {
  if (!object(value) || !id(value.id) || !string(value.name, 500) || !string(value.emoji, 32)
    || !color(value.color) || !string(value.tags, 4096) || !boolean(value.save)
    || !boolean(value.dock) || !number(value.start, 0) || !number(value.end, 0)
    || !integer(value.fadeIn, 0) || !integer(value.fadeOut, 0)) return false
  try {
    frameRange(value.start, value.end, Math.round(parent.duration * 48000), 48000)
    return true
  } catch {
    return false
  }
}

export const audioPath = (sound: Sound) => `audio/${sound.id}.bin`

export function validateManifest(value: unknown): Manifest {
  if (!object(value) || value.format !== 'milokusion' || value.version !== 1) {
    throw new Error('El ZIP no contiene una versión de respaldo compatible.')
  }
  if (!Array.isArray(value.sounds) || value.sounds.length > MAX_SOUNDS || !value.sounds.every(validSound)
      || !Array.isArray(value.drafts) || !validPreferences(value.preferences)) {
    throw new Error('El manifiesto contiene metadatos inválidos.')
  }
  const sounds = new Map(value.sounds.map(sound => [sound.id, sound]))
  if (sounds.size !== value.sounds.length) throw new Error('Hay identificadores de sonido repetidos.')
  const checked = new Set<string>()
  for (const sound of value.sounds) {
    if (!sound.source) continue
    const parent = sounds.get(sound.source.id)
    if (parent && sound.source.end > parent.duration + 0.0005) {
      throw new Error('El origen de un fragmento tiene límites inválidos.')
    }
    const visited = new Set<string>()
    let current: Sound | undefined = sound
    while (current && !checked.has(current.id)) {
      if (visited.has(current.id)) throw new Error('El respaldo contiene un ciclo de orígenes.')
      visited.add(current.id)
      current = current.source ? sounds.get(current.source.id) : undefined
    }
    for (const id of visited) checked.add(id)
  }
  const drafted = new Set<string>()
  for (const draft of value.drafts) {
    const parent = object(draft) && id(draft.id) ? sounds.get(draft.id) : undefined
    if (!parent || drafted.has(parent.id) || !Array.isArray(draft.regions)
      || !draft.regions.every((region: unknown) => validRegion(region, parent))
      || new Set(draft.regions.map((region: RegionDraft) => region.id)).size !== draft.regions.length) {
      throw new Error('El respaldo contiene un borrador inválido.')
    }
    drafted.add(parent.id)
  }
  return value as unknown as Manifest
}
