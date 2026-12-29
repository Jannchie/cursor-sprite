import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { readSettings, writeSettings } from '../main/settings.js'
import { breedOf, coatOf, colorOf, DEFAULTS, filesOf, normalize } from '../shared/characters.js'

const file = join(mkdtempSync(join(tmpdir(), 'cursor-sprite-')), 'deep', 'settings.json')

test('settings come back as they were written', () => {
  assert.deepEqual(readSettings(file), DEFAULTS)
  const mine = { cats: ['kimera', 'kimera', 'kimera#7fb82e', 'own:ginger'], size: 120, sleepAfter: 0, dizzyAfter: 0, footprints: true, shy: true }
  writeSettings(file, mine)
  assert.deepEqual(readSettings(file), mine)
})

test('broken files and values fall back one by one', () => {
  for (const text of ['', '{"size":', 'null', '[]', '7']) {
    writeFileSync(file, text)
    assert.deepEqual(readSettings(file), DEFAULTS)
  }
  assert.deepEqual(normalize({ cats: ['toString'], size: 9999, sleepAfter: '20', footprints: 1, shy: 'yes', extra: 1 }), DEFAULTS)
  for (const cats of [[], 'kimera', null, [7, null, 'kimera#fff', 'kimera#12345g', 'black#123456', 'own:../x', 'mixed']]) assert.deepEqual(normalize({ cats }).cats, DEFAULTS.cats)
  assert.deepEqual(normalize({ cats: ['nobody', 'penguin'] }).cats, ['penguin'])
  assert.equal(normalize({ cats: Array(20).fill('slime') }).cats.length, 12)
  assert.deepEqual(normalize({ cats: ['black'], size: -1 }, { ...DEFAULTS, size: 140 }), { ...DEFAULTS, cats: ['black'], size: 140 })
})

test('only the files the cats are in are loaded', () => {
  assert.deepEqual(filesOf(['kimera#f0563a', 'own:ginger', 'slime']), ['cursor-sprite.js'])
  assert.deepEqual(filesOf(['tuxedo']), ['cursor-sprite-classic.js'])
  assert.deepEqual(filesOf(['shorthair', 'black', 'white']), ['cursor-sprite.js', 'cursor-sprite-classic.js'])
})

test('the parts of a look', () => {
  assert.deepEqual(['kimera#f0563a', 'black', 'own:ginger'].map((l) => [breedOf(l), colorOf(l), coatOf(l)]), [
    ['kimera', '#f0563a', 'kimera#f0563a'], ['black', '', 'black'], ['ginger', '', 'ginger'],
  ])
})

test('settings up to 0.1.3 keep their cats', () => {
  const cats = (text) => { writeFileSync(file, text); return readSettings(file).cats }
  assert.deepEqual(cats('{"look":"mochi","size":120,"count":3}'), ['kimera', 'kimera#f0563a', 'kimera#7fb82e'])
  assert.equal(readSettings(file).size, 120)
  assert.deepEqual(cats('{"look":"kimera","color":"#F0563A","count":2}'), ['kimera#f0563a', 'kimera'])
  assert.deepEqual(cats('{"look":"mixed","color":"","count":6}'), ['shorthair', 'kimera', 'black', 'white', 'tuxedo', 'shorthair'])
  assert.deepEqual(cats('{"look":"own:ginger","count":2}'), ['own:ginger', 'own:ginger'])
  assert.deepEqual(cats('{"look":"toString","count":1e99}'), DEFAULTS.cats)
})
