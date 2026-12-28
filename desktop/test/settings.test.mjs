import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { readSettings, writeSettings } from '../main/settings.js'
import { DEFAULTS, filesOf, normalize } from '../shared/cat.js'

const file = join(mkdtempSync(join(tmpdir(), 'cursor-sprite-')), 'deep', 'settings.json')

test('settings come back as they were written', () => {
  assert.deepEqual(readSettings(file), DEFAULTS)
  const mine = { look: 'tuxedo', size: 120, sleepAfter: 0, count: 3 }
  writeSettings(file, mine)
  assert.deepEqual(readSettings(file), mine)
})

test('broken files and values fall back one by one', () => {
  for (const text of ['', '{"size":', 'null', '[]', '7']) {
    writeFileSync(file, text)
    assert.deepEqual(readSettings(file), DEFAULTS)
  }
  assert.deepEqual(normalize({ look: 'toString', size: 9999, sleepAfter: '20', count: 2.5, extra: 1 }), DEFAULTS)
  assert.deepEqual(normalize({ look: 'black', size: -1 }, { ...DEFAULTS, size: 140 }), { ...DEFAULTS, look: 'black', size: 140 })
})

test('a look loads only the files its coats are in', () => {
  assert.deepEqual(filesOf('mochi'), ['kitty.js'])
  assert.deepEqual(filesOf('tuxedo'), ['kitty-classic.js'])
  assert.deepEqual(filesOf('mixed'), ['kitty.js', 'kitty-classic.js'])
})
