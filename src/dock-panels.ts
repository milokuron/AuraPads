import type { Sound } from './model.ts'

export const dockSorts = [
  ['az', 'Nombre A–Z'], ['za', 'Nombre Z–A'], ['number-asc', 'Número ascendente'], ['number-desc', 'Número descendente'], ['manual', 'Manual'],
] as const
export const panelColors = [
  ['turquoise', 'Turquesa aurora'], ['amber', 'Ámbar solar'], ['violet', 'Violeta profundo'], ['silver', 'Plateado azulado'],
] as const
export const defaultPanelColor = panelColors[0][0]
export const panelDigits = '1234567890'.split('')
export const panelSoundKeys = 'abcdefghijklmnopqrstuvwxyz0123456789'.split('')

export interface DockPanel {
  id: string
  tag: string | null
  sort: typeof dockSorts[number][0]
  width: 'compact' | 'wide'
  color?: typeof panelColors[number][0]
  shortcut: string
  keys: { soundId: string; key: string }[]
  manualOrder?: string[]
}

export const starterPanels: DockPanel[] = [{ id: 'favorites', tag: null, sort: 'az', width: 'compact', shortcut: '', keys: [] }]
export const panelTitle = (panel: DockPanel) => panel.tag ?? 'Favoritos'
const alphabet = new Intl.Collator('es', { sensitivity: 'base' })
const numeric = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })
export const compareSoundNames = numeric.compare
export const searchableText = (value: string) =>
  value.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '')

export const panelTags = (sounds: Sound[]) => [...new Set(sounds.flatMap(sound => sound.tags))].sort(alphabet.compare)
export const inPanel = (sound: Sound, panel: DockPanel) => panel.tag === null ? sound.favorite : sound.tags.includes(panel.tag)

export function compareFirstNumber(a: string, b: string, descending = false) {
  const first = a.match(/\d+/)?.[0]
  const second = b.match(/\d+/)?.[0]
  if (first === undefined) return second === undefined ? 0 : 1
  if (second === undefined) return -1
  return descending ? numeric.compare(second, first) : numeric.compare(first, second)
}

export function panelSounds(sounds: Sound[], panel: DockPanel) {
  const direction = panel.sort === 'za' || panel.sort === 'number-desc' ? -1 : 1
  const sequence = panel.sort === 'manual'
    ? new Map([...new Set([...(panel.manualOrder ?? []), ...panel.keys.map(binding => binding.soundId)])].map((id, index) => [id, index]))
    : undefined
  return sounds.filter(sound => inPanel(sound, panel)).sort((a, b) => {
    if (sequence) {
      const difference = (sequence.get(a.id) ?? sequence.size) - (sequence.get(b.id) ?? sequence.size)
      if (difference) return difference
    }
    if (panel.sort === 'number-asc' || panel.sort === 'number-desc') {
      const difference = compareFirstNumber(a.name, b.name, direction < 0)
      if (difference) return difference
    }
    return direction * compareSoundNames(a.name, b.name) || a.order - b.order
  })
}

export function setPanelSort(panel: DockPanel, sort: DockPanel['sort'], sounds: Sound[]): DockPanel {
  if (sort !== 'manual' || panel.manualOrder) return { ...panel, sort }
  const bound = new Set(panel.keys.map(binding => binding.soundId))
  return { ...panel, sort, manualOrder: panelSounds(sounds, panel).filter(sound => bound.has(sound.id)).map(sound => sound.id) }
}

export function setPanelSoundKey(panel: DockPanel, soundId: string, key: string): DockPanel {
  const previous = panel.keys.find(binding => binding.soundId === soundId)
  if (key && panel.keys.some(binding => binding.key === key && binding.soundId !== soundId)) return panel
  const keys = previous && key
    ? panel.keys.map(binding => binding === previous ? { soundId, key } : binding)
    : key ? [...panel.keys, { soundId, key }] : panel.keys.filter(binding => binding.soundId !== soundId)
  if (panel.manualOrder === undefined && panel.sort !== 'manual') return { ...panel, keys }
  const order = panel.manualOrder ?? panel.keys.map(binding => binding.soundId)
  return { ...panel, keys, manualOrder: !key ? order.filter(id => id !== soundId) : previous ? order : [...order, soundId] }
}

export function insertRelative<T>(items: T[], item: T, target: T, after: boolean): T[] {
  if (item === target || !items.includes(item) || !items.includes(target)) return items
  const result = items.filter(value => value !== item)
  const index = result.indexOf(target) + Number(after)
  if (items.indexOf(item) === index) return items
  result.splice(index, 0, item)
  return result
}

export function panelDigit(event: Pick<KeyboardEvent, 'shiftKey' | 'code'>) {
  return event.shiftKey && /^Digit[0-9]$/.test(event.code) ? event.code.slice(-1) : ''
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const validId = (value: unknown): value is string => typeof value === 'string' && /^[a-z\d-]{1,90}$/i.test(value)

export function validDockPanels(value: unknown): value is DockPanel[] {
  if (!Array.isArray(value)) return false
  const ids = new Set<string>()
  const shortcuts = new Set<string>()
  for (const panel of value) {
    if (!record(panel) || !validId(panel.id) || ids.has(panel.id)
      || !(panel.tag === null || typeof panel.tag === 'string' && panel.tag.length <= 4096 && panel.tag.trim())
      || !dockSorts.some(([sort]) => sort === panel.sort)
      || !(panel.width === 'compact' || panel.width === 'wide')
      || (panel.color !== undefined && !panelColors.some(([color]) => color === panel.color))
      || typeof panel.shortcut !== 'string'
      || (panel.shortcut !== '' && (!panelDigits.includes(panel.shortcut) || shortcuts.has(panel.shortcut)))
      || !Array.isArray(panel.keys)) return false
    ids.add(panel.id)
    if (panel.shortcut) shortcuts.add(panel.shortcut)
    const keys = new Set<string>()
    const soundIds = new Set<string>()
    for (const binding of panel.keys) {
      if (!record(binding) || !validId(binding.soundId) || soundIds.has(binding.soundId)
        || typeof binding.key !== 'string' || !panelSoundKeys.includes(binding.key) || keys.has(binding.key)) return false
      soundIds.add(binding.soundId)
      keys.add(binding.key)
    }
    if (panel.manualOrder !== undefined && (!Array.isArray(panel.manualOrder)
      || new Set(panel.manualOrder).size !== panel.manualOrder.length
      || !panel.manualOrder.every(id => validId(id) && soundIds.has(id)))) return false
  }
  return true
}
