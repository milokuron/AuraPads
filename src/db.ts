import { Dexie, type Table } from 'dexie'
import type { Draft, Preferences, Sound } from './model.ts'
import { defaults } from './model.ts'

export class SoundDatabase extends Dexie {
  sounds!: Table<Sound, string>
  files!: Table<{ id: string; blob: Blob }, string>
  preferences!: Table<Preferences, string>
  drafts!: Table<Draft, string>

  constructor(name = 'milokusion') {
    super(name)
    this.version(1).stores({ sounds: 'id, hash, order, lastPlayed', files: 'id', preferences: 'id', drafts: 'id' })
    this.on('populate', () => this.preferences.add(defaults))
  }
}

export const db = new SoundDatabase()

export async function nextOrder(database = db) {
  return ((await database.sounds.orderBy('order').last())?.order ?? 0) + 1
}

export async function fileFor(id: string, database = db) {
  const entry = await database.files.get(id)
  if (!entry) throw new Error('El archivo de este sonido ya no está disponible.')
  return entry.blob
}

export async function addSounds(items: { sound: Sound; blob: Blob }[], database = db) {
  await database.transaction('rw', database.sounds, database.files, async () => {
    let order = await nextOrder(database)
    for (const { sound, blob } of items) {
      await database.sounds.add({ ...sound, order: order++ })
      await database.files.add({ id: sound.id, blob })
    }
  })
}

export async function setFavorites(ids: string[], favorite: boolean) {
  await db.transaction('rw', db.sounds, async () => {
    let order = await nextOrder()
    for (const id of ids) {
      const current = await db.sounds.get(id)
      if (current && current.favorite !== favorite) {
        await db.sounds.update(id, favorite ? { favorite, order: order++ } : { favorite })
      }
    }
  })
}

export async function removeSounds(ids: string[]) {
  await db.transaction('rw', db.sounds, db.files, db.drafts, db.preferences, async () => {
    await db.sounds.bulkDelete(ids)
    await db.files.bulkDelete(ids)
    await db.drafts.bulkDelete(ids)
    const panels = (await db.preferences.get('settings'))?.dockPanels
    const removed = new Set(ids)
    if (panels?.some(panel => panel.keys.some(binding => removed.has(binding.soundId)))) {
      await db.preferences.update('settings', {
        dockPanels: panels.map(panel => ({
          ...panel, keys: panel.keys.filter(binding => !removed.has(binding.soundId)),
          manualOrder: panel.manualOrder?.filter(id => !removed.has(id)),
        })),
      })
    }
  })
}

export async function recordPlayback(id: string, now = Date.now(), database = db) {
  await database.sounds.where('id').equals(id).modify(sound => {
    sound.plays += 1
    sound.lastPlayed = Math.max(sound.lastPlayed ?? 0, now)
  })
}

export async function resetStats(database = db) {
  await database.sounds.toCollection().modify({ plays: 0, lastPlayed: null })
}
