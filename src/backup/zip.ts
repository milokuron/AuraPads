import { BlobReader, BlobWriter, ZipReader, ZipWriter, type FileEntry } from '@zip.js/zip.js'
import { audio } from '../audio/engine.ts'
import { encodeWav } from '../audio/wav.ts'
import { db, fileFor, nextOrder, type SoundDatabase } from '../db.ts'
import { hashBlob } from '../imports.ts'
import { defaults, type Sound } from '../model.ts'
import { audioPath, MAX_ARCHIVE, MAX_ENTRY, MAX_MANIFEST, MAX_SOUNDS, validateManifest, type Manifest } from './manifest.ts'
import { saveAndroidFile } from './android-export.ts'

const opts = { useWebWorkers: false, useCompressionStream: true }

export async function download(blob: Blob, filename: string) {
  if (window.AuraPadsAndroid) return saveAndroidFile(window.AuraPadsAndroid, blob, filename)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export const safeName = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 110).trim() || 'sonido'

async function makeZip(write: (add: (name: string, blob: Blob) => Promise<unknown>) => Promise<void>) {
  const zip = new ZipWriter(new BlobWriter('application/zip'), opts)
  try {
    await write((name, blob) => zip.add(name, new BlobReader(blob), { level: 0 }))
  } catch (error) {
    await zip.close().catch(() => undefined)
    throw error
  }
  return zip.close()
}

export async function exportBackup(database = db) {
  const { manifest, files } = await database.transaction('r', database.sounds, database.files,
    database.preferences, database.drafts, async () => {
      const manifest: Manifest = {
        format: 'milokusion', version: 1, sounds: await database.sounds.toArray(),
        preferences: await database.preferences.get('settings') ?? defaults, drafts: await database.drafts.toArray(),
      }
      const files = await database.files.bulkGet(manifest.sounds.map(sound => sound.id))
      return { manifest, files }
    })
  const metadata = new Blob([JSON.stringify(manifest)], { type: 'application/json' })
  if (metadata.size > MAX_MANIFEST || manifest.sounds.length > MAX_SOUNDS
      || manifest.sounds.reduce((sum, sound) => sum + sound.size + 512, metadata.size) > MAX_ARCHIVE) {
    throw new Error('La biblioteca supera el límite de 2 GB o 10.000 archivos por respaldo.')
  }
  return makeZip(async add => {
    await add('manifest.json', metadata)
    for (const [index, sound] of manifest.sounds.entries()) {
      const file = files[index]
      if (!file || file.blob.size !== sound.size) throw new Error(`Falta el archivo de «${sound.name}».`)
      await add(audioPath(sound), file.blob)
    }
  })
}

export async function exportWav(sound: Sound) {
  if (sound.mime === 'audio/wav' && sound.kind === 'clip') return fileFor(sound.id)
  return encodeWav(await audio.buffer(sound.id))
}

export async function exportSelection(sounds: Sound[]) {
  return makeZip(async add => {
    const used = new Set<string>()
    for (const sound of sounds) {
      const stem = safeName(sound.name)
      let name = stem + '.wav'
      let copy = 2
      while (used.has(name.toLowerCase())) name = `${stem} (${copy++}).wav`
      used.add(name.toLowerCase())
      await add(name, await exportWav(sound))
    }
  })
}

export interface Backup {
  manifest: Manifest
  files: Map<string, Blob>
}

async function readEntry(entry: FileEntry, mime: string) {
  const parts: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  await entry.getData(new WritableStream<Uint8Array>({
    write(chunk) {
      size += chunk.byteLength
      if (size > entry.uncompressedSize) throw new Error('El tamaño real de una entrada excede el declarado.')
      parts.push(new Uint8Array(chunk))
    },
  }), { checkSignature: true })
  if (size !== entry.uncompressedSize) throw new Error('Una entrada del ZIP tiene un tamaño incorrecto.')
  return new Blob(parts, { type: mime })
}

export async function inspectBackup(blob: Blob): Promise<Backup> {
  if (blob.size > MAX_ARCHIVE) throw new Error('El respaldo supera el límite de 2 GB.')
  const zip = new ZipReader(new BlobReader(blob), opts)
  try {
    const map = new Map<string, FileEntry>()
    let total = 0
    for await (const entry of zip.getEntriesGenerator()) {
      const { filename, uncompressedSize, compressedSize } = entry
      if (entry.directory || entry.encrypted || map.has(filename) || map.size >= MAX_SOUNDS + 1
          || (filename !== 'manifest.json' && !/^audio\/[a-z\d-]{1,90}\.bin$/i.test(filename))
          || !Number.isSafeInteger(uncompressedSize) || uncompressedSize < 1
          || uncompressedSize > (filename === 'manifest.json' ? MAX_MANIFEST : MAX_ENTRY)
          || !Number.isSafeInteger(compressedSize) || compressedSize < 1 || compressedSize > blob.size) {
        throw new Error('El ZIP contiene una ruta, un tamaño o una entrada no permitidos.')
      }
      total += uncompressedSize
      if (total > MAX_ARCHIVE) throw new Error('El contenido del ZIP excede 2 GB.')
      map.set(filename, entry)
    }
    const metadata = map.get('manifest.json')
    if (!metadata) throw new Error('Falta el manifiesto del respaldo.')
    const json = await (await readEntry(metadata, 'application/json')).text()
    let data: unknown
    try { data = JSON.parse(json) }
    catch { throw new Error('El manifiesto no contiene JSON válido.') }
    const manifest = validateManifest(data)
    if (map.size !== manifest.sounds.length + 1) throw new Error('El manifiesto y los archivos del ZIP no coinciden.')
    for (const sound of manifest.sounds) {
      if (map.get(audioPath(sound))?.uncompressedSize !== sound.size) {
        throw new Error(`Falta el archivo de «${sound.name}» o su tamaño es incorrecto.`)
      }
    }
    const files = new Map<string, Blob>()
    for (const sound of manifest.sounds) {
      const file = await readEntry(map.get(audioPath(sound))!, sound.mime)
      if (await hashBlob(file) !== sound.hash) throw new Error(`El archivo de «${sound.name}» está dañado.`)
      files.set(sound.id, file)
    }
    return { manifest, files }
  } catch (error) {
    if (error instanceof Error && error.message === 'Unsafe filename') {
      throw new Error('El ZIP contiene una ruta de archivo no permitida.')
    }
    throw error
  } finally {
    await zip.close()
  }
}

export async function restoreBackup(backup: Backup, mode: 'merge' | 'replace', database: SoundDatabase = db) {
  const { sounds, files, preferences, drafts } = database
  return database.transaction('rw', sounds, files, preferences, drafts, async () => {
    if (mode === 'replace') {
      await Promise.all([sounds.clear(), files.clear(), drafts.clear()])
      await preferences.put(backup.manifest.preferences)
    }
    const existing = await sounds.toArray()
    const usedIds = new Set(existing.flatMap(sound => sound.source ? [sound.id, sound.source.id] : [sound.id]))
    const usedKeys = new Set(existing.map(sound => sound.shortcut).filter(Boolean))
    const idMap = new Map<string, string>()
    const incoming = new Set(backup.manifest.sounds.flatMap(sound => sound.source ? [sound.id, sound.source.id] : [sound.id]))
    let rekeyed = 0
    for (const id of incoming) {
      let newId = id
      if (usedIds.has(id)) {
        do { newId = crypto.randomUUID() } while (usedIds.has(newId) || incoming.has(newId))
        rekeyed++
      }
      usedIds.add(newId)
      idMap.set(id, newId)
    }
    let skippedKeys = 0
    let order = await nextOrder(database)
    for (const sound of [...backup.manifest.sounds].sort((a, b) => a.order - b.order)) {
      const id = idMap.get(sound.id)!
      const file = backup.files.get(sound.id)
      if (!file || file.size !== sound.size) throw new Error('No se encontró el archivo validado.')
      const shortcut = usedKeys.has(sound.shortcut) ? '' : sound.shortcut
      if (shortcut) usedKeys.add(shortcut)
      if (sound.shortcut && !shortcut) skippedKeys++
      const source = sound.source && { ...sound.source, id: idMap.get(sound.source.id)! }
      await sounds.add({ ...sound, id, source, shortcut, order: mode === 'merge' ? order++ : sound.order })
      await files.add({ id, blob: file })
    }
    for (const draft of backup.manifest.drafts) {
      await drafts.add({ id: idMap.get(draft.id)!, regions: draft.regions.map(region => ({
        ...region, id: idMap.get(region.id) ?? region.id,
      })) })
    }
    return { rekeyed, skippedKeys, imported: backup.manifest.sounds.length }
  })
}
