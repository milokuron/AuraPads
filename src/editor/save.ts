import { encodeWav, frameRange } from '../audio/wav.ts'
import { db, nextOrder } from '../db.ts'
import { hashBlob, MAX_FILE } from '../imports.ts'
import { normalizeTags, type RegionDraft, type Sound } from '../model.ts'

export function persistDraft(sourceId: string, regions: RegionDraft[]) {
  return db.transaction('rw', db.sounds, db.drafts, async () => {
    if (!await db.sounds.get(sourceId)) throw new Error('Se eliminó el sonido original en otra pestaña.')
    if (regions.length) await db.drafts.put({ id: sourceId, regions })
    else await db.drafts.delete(sourceId)
  })
}

export async function saveRegion(source: Sound, buffer: AudioBuffer, region: RegionDraft, remaining: RegionDraft[]) {
  const name = region.name.trim()
  if (!name) throw new Error('Escribe un nombre para el fragmento.')
  const range = frameRange(region.start, region.end, buffer.length, buffer.sampleRate)
  if ((range.last - range.first) * buffer.numberOfChannels * 2 + 44 > MAX_FILE) {
    throw new Error('El WAV supera 512 MB. Selecciona un fragmento más corto.')
  }
  const blob = encodeWav(buffer, region.start, region.end, region.fadeIn, region.fadeOut)
  const hash = await hashBlob(blob)
  await db.transaction('rw', db.sounds, db.files, db.drafts, async () => {
    if (!await db.sounds.get(source.id)) throw new Error('Se eliminó el sonido original en otra pestaña.')
    const existing = await db.sounds.get(region.id)
    if (existing && existing.source?.id !== source.id) throw new Error('El identificador del fragmento ya está en uso.')
    if (!existing) {
      await db.sounds.add({
        id: region.id, name, emoji: region.emoji.trim(), color: region.color, duration: range.duration,
        tags: normalizeTags(region.tags), volume: 1, favorite: region.dock, order: await nextOrder(),
        kind: 'clip', source: { id: source.id, name: source.name, start: range.first / buffer.sampleRate, end: range.last / buffer.sampleRate },
        createdAt: Date.now(), plays: 0, lastPlayed: null, shortcut: '',
        notes: '', url: source.url, mime: 'audio/wav', hash, size: blob.size, filename: name + '.wav',
      })
      await db.files.add({ id: region.id, blob })
    }
    if (remaining.length) await db.drafts.put({ id: source.id, regions: remaining })
    else await db.drafts.delete(source.id)
  })
}
