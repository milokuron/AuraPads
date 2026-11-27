import type { Sound } from './model.ts'
import { compareFirstNumber, compareSoundNames } from './dock-panels.ts'

export const librarySortOptions = {
  newest: 'Más recientes primero',
  oldest: 'Más antiguos primero',
  nameAsc: 'Nombre A–Z',
  nameDesc: 'Nombre Z–A',
  'number-asc': 'Número ascendente',
  'number-desc': 'Número descendente',
  most: 'Más usados',
  least: 'Menos usados',
  shortest: 'Menor duración',
  longest: 'Mayor duración',
} as const

export type LibrarySort = keyof typeof librarySortOptions

export interface LibraryViewState {
  search: string
  kind: 'all' | Sound['kind']
  tag: string
  favoritesOnly: boolean
  scroll: number
}

const byName = (a: Sound, b: Sound) => compareSoundNames(a.name, b.name)
const newest = (a: Sound, b: Sound) => b.createdAt - a.createdAt
const comparators: Record<LibrarySort, (a: Sound, b: Sound) => number> = {
  newest,
  oldest: (a, b) => newest(b, a),
  nameAsc: byName,
  nameDesc: (a, b) => byName(b, a),
  'number-asc': (a, b) => compareFirstNumber(a.name, b.name) || byName(a, b),
  'number-desc': (a, b) => compareFirstNumber(a.name, b.name, true) || byName(b, a),
  most: (a, b) => b.plays - a.plays,
  least: (a, b) => a.plays - b.plays,
  shortest: (a, b) => a.duration - b.duration,
  longest: (a, b) => b.duration - a.duration,
}

export function isLibrarySort(value: unknown): value is LibrarySort {
  return typeof value === 'string' && Object.hasOwn(librarySortOptions, value)
}

export function sortLibrary(sounds: Sound[], sort: LibrarySort) {
  return [...sounds].sort((a, b) => comparators[sort](a, b) || newest(a, b) || byName(a, b) || a.id.localeCompare(b.id))
}
