import assert from 'node:assert/strict'
import { test } from 'node:test'
import { serializeCatalog } from '../src/backup/catalog.ts'

test('exporta solo nombres y etiquetas, incluso cuando faltan etiquetas o se repiten nombres', () => {
  const sounds = [
    { name: 'Pad 10', tags: [], notes: 'Dato privado' },
    { name: 'Pad 2', tags: ['Música', 'Cierre'] },
    { name: 'Pad 2', tags: ['Transición'] },
  ]
  assert.deepEqual(JSON.parse(serializeCatalog(sounds)), {
    format: 'milokusion-catalog',
    version: 1,
    sounds: [
      { name: 'Pad 2', tags: ['Música', 'Cierre'] },
      { name: 'Pad 2', tags: ['Transición'] },
      { name: 'Pad 10', tags: [] },
    ],
  })
  assert.equal(sounds[0].name, 'Pad 10')
})
