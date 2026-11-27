import type { DockPanel } from './dock-panels.ts'
import type { AuroraPatternId } from './aurora.ts'

export interface Sound {
  id: string
  name: string
  emoji: string
  color: string
  tags: string[]
  duration: number
  createdAt: number
  favorite: boolean
  order: number
  plays: number
  lastPlayed: number | null
  volume: number
  shortcut: string
  filename: string
  mime: string
  size: number
  hash: string
  kind: 'original' | 'clip'
  source?: { id: string; name: string; start: number; end: number }
  url: string
  notes: string
}

export interface Preferences {
  dockPanels?: DockPanel[]
  librarySort?: LibrarySort
  auroraPattern?: AuroraPatternId
  id: 'settings'
  volume: number
  mode: 'exclusive' | 'layered'
  repeat: 'restart' | 'stop' | 'layer'
  fadeMs: number
}

export interface RegionDraft {
  id: string
  name: string
  start: number
  end: number
  emoji: string
  color: string
  tags: string
  save: boolean
  dock: boolean
  fadeIn: number
  fadeOut: number
}

export interface Draft {
  id: string
  regions: RegionDraft[]
}

export const defaults: Preferences = {
  id: 'settings', volume: 0.8, mode: 'exclusive', repeat: 'restart', fadeMs: 0,
}

export const colors = ['#a78bfa', '#c3ff6a', '#fb8fb1', '#6adbc9', '#81b5ff', '#ffb774']
export const normalizeTags = (tags: string) => [...new Set(tags.split(',').map(tag => tag.trim()).filter(Boolean))]

export function countSoundTags(sounds: readonly Sound[]) {
  const counts = new Map<string, number>()
  for (const sound of sounds) {
    for (const tag of new Set(sound.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return counts
}
export const shortcutPattern = /^[a-z0-9]$/i
export const formatTime = (seconds: number, precise = false) => {
  const ms = Math.max(0, Math.round(seconds * 1000))
  const whole = Math.floor(ms / 1000)
  return [Math.floor(whole / 60), whole % 60].map(unit => String(unit).padStart(2, '0')).join(':')
    + (precise ? '.' + String(ms % 1000).padStart(3, '0') : '')
}

const shortSeconds = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 })
export function formatDockDuration(seconds: number) {
  if (seconds >= 60) return formatTime(seconds)
  if (seconds < 0.01) return '<0,01 s'
  return shortSeconds.format(seconds) + ' s'
}
export function readableSize(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${(bytes / 1024).toFixed(1)} KB`
}

export function errorText(error: unknown) {
  if (error instanceof Error && error.name === 'QuotaExceededError') {
    return 'El navegador se quedó sin espacio. Libera almacenamiento o elimina archivos que ya hayas respaldado.'
  }
  if (error instanceof RangeError || (error instanceof Error && error.name === 'OutOfMemoryError')) {
    return 'Memoria insuficiente para procesar el archivo. Prueba con un archivo más corto.'
  }
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}
import type { LibrarySort } from './library-state.ts'

