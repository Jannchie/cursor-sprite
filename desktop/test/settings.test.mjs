import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { readSettings, writeSettings } from '../main/settings.js'
import { coatsOf, COLORS, DEFAULTS, filesOf, normalize } from '../shared/cat.js'

const file = join(mkdtempSync(join(tmpdir(), 'cursor-sprite-')), 'deep', 'settings.json')

test('settings come back as they were written', () => {
  assert.deepEqual(readSettings(file), DEFAULTS)
  const mine = { look: 'tuxedo', color: '#7fb82e', size: 120, sleepAfter: 0, dizzyAfter: 0, count: 3 }
  writeSettings(file, mine)
  assert.deepEqual(readSettings(file), mine)
})

test('broken files and values fall back one by one', () => {
  for (const text of ['', '{"size":', 'null', '[]', '7']) {
    writeFileSync(file, text)
    assert.deepEqual(readSettings(file), DEFAULTS)
  }
  assert.deepEqual(normalize({ look: 'toString', size: 9999, sleepAfter: '20', count: 2.5, extra: 1 }), DEFAULTS)
  for (const color of ['red', '#fff', '#12345g', '#1234567', 7]) assert.equal(normalize({ color }).color, '')
  assert.equal(normalize({ color: '#F0563A' }).color, '#f0563a')
  assert.equal(normalize({ color: '' }, { ...DEFAULTS, color: '#f0563a' }).color, '')
  assert.deepEqual(normalize({ look: 'black', size: -1 }, { ...DEFAULTS, size: 140 }), { ...DEFAULTS, look: 'black', size: 140 })
})

test('a look loads only the files its coats are in', () => {
  assert.deepEqual(filesOf('kimera'), ['kitty.js'])
  assert.deepEqual(filesOf('tuxedo'), ['kitty-classic.js'])
  assert.deepEqual(filesOf('mixed'), ['kitty.js', 'kitty-classic.js'])
})

test('no crowd is all of a kind', () => {
  const tally = (list) => Object.values(Object.groupBy(list, (v) => v)).map((v) => v.length)
  const kimeras = coatsOf({ look: 'kimera', color: '#123456' })
  assert.equal(kimeras[0], 'kimera#123456')
  assert.equal(new Set(kimeras.slice(0, 1 + COLORS.length)).size, 1 + COLORS.length)
  assert.deepEqual(coatsOf({ look: 'kimera', color: '' }).slice(0, 2), ['kimera', 'kimera#f0563a'])
  for (let n = 5; n <= 12; n++) {
    const breeds = tally(coatsOf({ look: 'mixed', color: '' }).slice(0, n).map((c) => c.split('#')[0]))
    assert.equal(breeds.length, 5)
    assert.ok(Math.max(...breeds) - Math.min(...breeds) <= 1)
  }
})

test('settings of 0.1.1 keep their cat under its new name', () => {
  writeFileSync(file, '{"look":"mochi","size":120,"sleepAfter":60,"count":3}')
  assert.deepEqual(readSettings(file), { ...DEFAULTS, look: 'kimera', size: 120, sleepAfter: 60, count: 3 })
})
