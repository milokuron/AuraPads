import { audio } from './audio/engine.ts'
import { addSounds, db } from './db.ts'
import { colors, type Sound } from './model.ts'

export const LARGE_FILE = 48 * 1024 ** 2
export const MAX_FILE = 512 * 1024 ** 2

export async function hashBlob(blob: Blob) {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function importFile(file: File, duplicate: (existing: Sound) => Promise<boolean>) {
  if (!file.size) throw new Error('El archivo está vacío.')
  if (file.size > MAX_FILE) throw new Error('El archivo supera 512 MB. Convierte el audio o divide la compilación.')
  const hash = await hashBlob(file)
  const existing = await db.sounds.where('hash').equals(hash).first()
  if (existing && !await duplicate(existing)) return null
  let decoded: AudioBuffer
  try {
    decoded = await audio.decode(file)
  } catch (error) {
    if (error instanceof RangeError || (error instanceof Error && error.name === 'OutOfMemoryError')) throw error
    throw new Error('El navegador no pudo decodificar la pista. Convierte el archivo a WAV, MP3 u otro formato admitido.')
  }
  if (!Number.isFinite(decoded.duration) || decoded.duration <= 0) throw new Error('El archivo no contiene audio reproducible.')
  const sound: Sound = {
    id: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, '') || file.name, emoji: '', color: colors[0],
    tags: [], duration: decoded.duration, createdAt: Date.now(), favorite: false, order: 0,
    plays: 0, lastPlayed: null, volume: 1, shortcut: '', filename: file.name, mime: file.type,
    size: file.size, hash, kind: 'original', url: '', notes: '',
  }
  await addSounds([{ sound, blob: file }])
  return sound
}
