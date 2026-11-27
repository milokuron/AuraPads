import 'fake-indexeddb/auto'
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { BlobReader, BlobWriter, ZipWriter } from '@zip.js/zip.js'
import { addSounds, recordPlayback, resetStats, SoundDatabase } from '../src/db.ts'
import { defaults, type Sound } from '../src/model.ts'
import { hashBlob } from '../src/imports.ts'
import { exportBackup, inspectBackup, restoreBackup } from '../src/backup/zip.ts'
import { validateManifest } from '../src/backup/manifest.ts'
import { encodeWav } from '../src/audio/wav.ts'
import { panelDigit, panelSounds, starterPanels, validDockPanels, type DockPanel } from '../src/dock-panels.ts'

async function fixture(id = 'original') {
  const blob = encodeWav({
    length: 8000, sampleRate: 8000, numberOfChannels: 1, getChannelData: () => new Float32Array(8000),
  })
  const sound: Sound = {
    id, name: 'Sintético', kind: 'original', emoji: '🔊', color: '#ffaaff', tags: ['prueba'], duration: 1,
    createdAt: 1000, favorite: true, order: 0, plays: 0, lastPlayed: null, volume: 0.8,
    shortcut: 'k', filename: 'sintetico.wav', mime: 'audio/wav', size: blob.size, hash: await hashBlob(blob), url: '', notes: '',
  }
  return { sound, blob }
}

test('registra reproducciones sin pisar incrementos ni retroceder la fecha y permite reiniciar', async () => {
  const database = new SoundDatabase('stats')
  try {
    await addSounds([await fixture()], database)
    await Promise.all([100, 300, 200].map(now => recordPlayback('original', now, database)))
    await recordPlayback('inexistente', 500, database)
    const before = await database.sounds.get('original')
    assert.equal(before?.plays, 3)
    assert.equal(before?.lastPlayed, 300)
    assert.equal(await database.sounds.count(), 1)
    await resetStats(database)
    const after = await database.sounds.get('original')
    assert.equal(after?.plays, 0)
    assert.equal(after?.lastPlayed, null)
  } finally { await database.delete() }
})

test('respaldo ZIP completo, remapeo al combinar y rollback al reemplazar', async () => {
  const database = new SoundDatabase('source')
  const target = new SoundDatabase('target')
  try {
    const original = await fixture()
    const fragment = await fixture('fragment')
    fragment.sound = { ...fragment.sound, shortcut: 'f', kind: 'clip', source: { id: 'original', name: 'Sintético', start: 0, end: 1 } }
    await addSounds([original, fragment], database)
    const dockPanels: DockPanel[] = [{ id: 'prueba', tag: 'prueba', sort: 'number-asc', width: 'wide',
      shortcut: '1', keys: [{ soundId: 'fragment', key: 's' }] }]
    await database.preferences.update('settings', { volume: 0.37, mode: 'layered', dockPanels })
    await recordPlayback('fragment', 300, database)
    await database.drafts.add({ id: 'original', regions: [{ id: 'draft-a', name: 'Prueba', start: 0, end: 0.5,
      emoji: '', color: '#aabbcc', tags: '', save: true, dock: true, fadeIn: 0, fadeOut: 0 }] })
    const archive = await exportBackup(database)
    const backup = await inspectBackup(archive)
    assert.equal(backup.files.get('original')?.size, original.blob.size)
    assert.equal(backup.manifest.preferences.volume, 0.37)
    assert.deepEqual(backup.manifest.preferences.dockPanels, dockPanels)
    assert.equal(backup.manifest.sounds.find(sound => sound.id === 'fragment')?.plays, 1)
    await restoreBackup(backup, 'replace', target)
    assert.equal((await target.preferences.get('settings'))?.mode, 'layered')
    assert.deepEqual((await target.preferences.get('settings'))?.dockPanels, dockPanels)
    await target.preferences.update('settings', { dockPanels: [] })
    const extras = await restoreBackup(backup, 'merge', target)
    assert.deepEqual((await target.preferences.get('settings'))?.dockPanels, [])
    assert.equal(extras.rekeyed, 2)
    assert.equal(extras.skippedKeys, 2)
    const copied = (await target.sounds.toArray()).find(sound => sound.kind === 'clip' && sound.id !== 'fragment')
    assert.ok(copied?.source?.id && copied.source.id !== 'original')
    assert.ok(await target.sounds.get(copied.source.id))
    assert.equal(await target.drafts.count(), 2)
    const incomplete = { ...backup, files: new Map(backup.files) }
    incomplete.files.delete('fragment')
    await assert.rejects(restoreBackup(incomplete, 'replace', target))
    assert.equal(await target.sounds.count(), 4)
    assert.equal(await target.files.count(), 4)
    assert.equal(await target.drafts.count(), 2)
  } finally { await database.delete(); await target.delete() }
})

test('rechaza rutas fuera del formato, manifiestos inválidos y archivos discordantes', async () => {
  const zip = new ZipWriter(new BlobWriter(), { useWebWorkers: false })
  await zip.add('../fuera', new BlobReader(new Blob(['inválido'])), { level: 0 })
  await assert.rejects(inspectBackup(await zip.close()), /ruta/)
  assert.throws(() => validateManifest({ format: 'milokusion', version: 2 }))
  const { sound, blob } = await fixture()
  assert.throws(() => validateManifest({ format: 'milokusion', version: 1, sounds: [sound, sound], preferences: defaults, drafts: [] }))
  const bad = new ZipWriter(new BlobWriter(), { useWebWorkers: false })
  const manifest = { format: 'milokusion', version: 1, sounds: [sound], preferences: defaults, drafts: [] }
  assert.deepEqual(validateManifest(manifest).preferences, defaults)
  await bad.add('manifest.json', new BlobReader(new Blob([JSON.stringify(manifest)])), { level: 0 })
  await bad.add('audio/original.bin', new BlobReader(new Blob([new Uint8Array(blob.size)])), { level: 0 })
  await assert.rejects(inspectBackup(await bad.close()), /dañado/)
})

test('filtra por etiqueta y ordena por número o nombre sin mover el vínculo del atajo', async () => {
  const { sound } = await fixture()
  const tagged = [
    { ...sound, name: 'Risa 10' }, { ...sound, id: 'two', name: 'Risa 2' },
    { ...sound, id: 'name', name: 'Carcajada' }, { ...sound, id: 'other', name: 'Risa 1', tags: ['otra'] },
  ]
  const panel: DockPanel = { ...starterPanels[0], tag: 'prueba', sort: 'number-asc',
    keys: [{ soundId: 'two', key: 'a' }] }
  assert.deepEqual(panelSounds(tagged, panel).map(item => item.id), ['two', 'original', 'name'])
  assert.deepEqual(panelSounds(tagged, { ...panel, sort: 'number-desc' }).map(item => item.id), ['original', 'two', 'name'])
  assert.deepEqual(panelSounds(tagged, { ...panel, sort: 'az' }).map(item => item.id), ['name', 'two', 'original'])
  assert.deepEqual(panel.keys, [{ soundId: 'two', key: 'a' }])
})

test('interpreta Mayús + número y valida conflictos por panel y por sonido', () => {
  const panel: DockPanel = { ...starterPanels[0], shortcut: '1', keys: [{ soundId: 'a', key: 's' }] }
  const other = { ...panel, id: 'otro', shortcut: '2' }
  assert.equal(panelDigit({ shiftKey: true, code: 'Digit1' }), '1')
  assert.equal(panelDigit({ shiftKey: false, code: 'Digit1' }), '')
  assert.equal(panelDigit({ shiftKey: true, code: 'Numpad1' }), '')
  assert.equal(validDockPanels([panel, other]), true)
  assert.equal(validDockPanels([panel, { ...other, shortcut: '1' }]), false)
  assert.equal(validDockPanels([{ ...panel, keys: [...panel.keys, { soundId: 'b', key: 's' }] }]), false)
})
