import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { readSettings, writeSettings } from '../main/settings.js'
import { LANGS, NAMES, speaks, WORDS } from '../shared/words.js'
import { breedOf, coatOf, colorOf, DEFAULTS, filesOf, normalize } from '../shared/characters.js'

const file = join(mkdtempSync(join(tmpdir(), 'cursor-sprite-')), 'deep', 'settings.json')

test('settings come back as they were written', () => {
  assert.deepEqual(readSettings(file), DEFAULTS)
  const mine = { cats: ['hachiware-kimera', 'hachiware-kimera', 'hachiware-kimera#7fb82e', 'own:ginger'], size: 120, sleepAfter: 0, dizzyAfter: 0, footprints: true, shy: true, friends: true, language: 'ko' }
  writeSettings(file, mine)
  assert.deepEqual(readSettings(file), mine)
})

test('broken files and values fall back one by one', () => {
  for (const text of ['', '{"size":', 'null', '[]', '7']) {
    writeFileSync(file, text)
    assert.deepEqual(readSettings(file), DEFAULTS)
  }
  assert.deepEqual(normalize({ cats: ['toString'], size: 9999, sleepAfter: '20', footprints: 1, shy: 'yes', friends: 1, language: 'fr', extra: 1 }), DEFAULTS)
  for (const cats of [[], 'hachiware-kimera', null, [7, null, 'hachiware-kimera#fff', 'hachiware-kimera#12345g', 'black#123456', 'own:../x', 'mixed']]) assert.deepEqual(normalize({ cats }).cats, DEFAULTS.cats)
  assert.deepEqual(normalize({ cats: ['nobody', 'penguin'] }).cats, ['penguin'])
  assert.equal(normalize({ cats: Array(20).fill('slime') }).cats.length, 12)
  assert.deepEqual(normalize({ cats: ['black'], size: -1 }, { ...DEFAULTS, size: 140 }), { ...DEFAULTS, cats: ['black'], size: 140 })
})

test('only the files the cats are in are loaded', () => {
  assert.deepEqual(filesOf(['hachiware-kimera#f0563a', 'own:ginger', 'slime']), ['cursor-sprite.js'])
  assert.deepEqual(filesOf(['tuxedo']), ['cursor-sprite-classic.js'])
  assert.deepEqual(filesOf(['shorthair', 'black', 'white']), ['cursor-sprite.js', 'cursor-sprite-classic.js'])
})

test('the parts of a look', () => {
  assert.deepEqual(['hachiware-kimera#f0563a', 'black', 'own:ginger'].map((l) => [breedOf(l), colorOf(l), coatOf(l)]), [
    ['hachiware-kimera', '#f0563a', 'hachiware-kimera#f0563a'], ['black', '', 'black'], ['ginger', '', 'ginger'],
  ])
})

test('older settings keep their cats', () => {
  const cats = (text) => { writeFileSync(file, text); return readSettings(file).cats }
  assert.deepEqual(cats('{"look":"kimera","size":120,"count":3}'), ['hachiware-kimera', 'hachiware-kimera#f0563a', 'hachiware-kimera#7fb82e'])
  assert.equal(readSettings(file).size, 120)
  assert.deepEqual(cats('{"look":"hachiware-kimera","color":"#F0563A","count":2}'), ['hachiware-kimera#f0563a', 'hachiware-kimera'])
  assert.deepEqual(cats('{"look":"mixed","color":"","count":6}'), ['shorthair', 'hachiware-kimera', 'black', 'white', 'tuxedo', 'shorthair'])
  assert.deepEqual(cats('{"cats":["kimera","kimera#7fb82e","own:maa"]}'), ['hachiware-kimera', 'hachiware-kimera#7fb82e', 'own:maa'])
  assert.deepEqual(cats('{"look":"own:ginger","count":2}'), ['own:ginger', 'own:ginger'])
  assert.deepEqual(cats('{"look":"toString","count":1e99}'), DEFAULTS.cats)
})

test('every language has all the words', () => {
  const shape = (o) => Object.entries(o).map(([k, v]) => `${k} ${typeof v} ${Array.isArray(v) ? v.length : ''}`).sort()
  for (const l of Object.keys(LANGS)) {
    assert.deepEqual(shape(WORDS[l]), shape(WORDS.en), l)
    assert.deepEqual(shape(NAMES[l]), shape(NAMES.en), l)
  }
})

test('the language is the first wanted that there is', () => {
  assert.equal(speaks(['fr-FR', 'ko-KR', 'en-US']), 'ko')
  assert.equal(speaks(['', null, 'zh-Hant-TW']), 'zh')
  assert.equal(speaks(['fr']), 'en')
})
