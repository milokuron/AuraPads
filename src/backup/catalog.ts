import type { Sound } from '../model.ts'

export function serializeCatalog(sounds: readonly Pick<Sound, 'name' | 'tags'>[]) {
  const entries = sounds.map(({ name, tags }) => ({ name, tags: [...tags] }))
  entries.sort((left, right) => left.name.localeCompare(right.name, 'es', { numeric: true }))
  return JSON.stringify({ format: 'milokusion-catalog', version: 1, sounds: entries }, null, 2) + '\n'
}
