import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createModels, LARGEST } from '../main/models.js'
import { coatsOf, DEFAULTS, filesOf, isModelName, normalize } from '../shared/cat.js'

const home = mkdtempSync(join(tmpdir(), 'cursor-sprite-'))
const fresh = () => join(mkdtempSync(join(home, 'm-')), 'models')

test('a model is kept as it came, replaced under the same name, and removed', () => {
  const models = createModels(fresh())
  assert.deepEqual(models.list(), [])
  assert.equal(models.read('ginger'), null)
  assert.ok(models.save('ginger', 'Here it is: {"name":"ginger"} 猫') > 0)
  assert.equal(models.read('ginger'), 'Here it is: {"name":"ginger"} 猫')
  models.save('ginger', '{}')
  assert.equal(models.read('ginger'), '{}')
  models.save('smoke-2', '{}')
  assert.deepEqual(models.list().map((m) => m.name).sort(), ['ginger', 'smoke-2'])
  models.remove('ginger')
  models.remove('ginger')
  assert.deepEqual(models.list().map((m) => m.name), ['smoke-2'])
})

test('nothing is written, read or removed outside the folder', () => {
  const dir = fresh(), models = createModels(dir), outside = join(dir, '..', 'settings.json')
  writeFileSync(outside, 'mine')
  for (const name of ['../settings', '..\\settings', 'a/b', 'a.b', 'Ginger', '', '-a', 'a'.repeat(33), 'con', 'com1', 'kimera', 'mochi', 'white', null, undefined, 7, ['ginger'], {}]) {
    assert.equal(isModelName(name), false)
    assert.throws(() => models.save(name, '{}'))
    assert.equal(models.read(name), null)
    models.remove(name)
  }
  assert.deepEqual(readdirSync(join(dir, '..')), ['settings.json'])
})

test('only text of a fair size is taken', () => {
  const dir = fresh(), models = createModels(dir)
  for (const text of ['', null, 7, {}, Buffer.from('{}'), 'x'.repeat(LARGEST + 1), '猫'.repeat(LARGEST / 3 + 1)]) assert.throws(() => models.save('ginger', text))
  assert.equal(existsSync(join(dir, 'ginger.json')), false)
  models.save('ginger', 'x'.repeat(LARGEST))
  writeFileSync(join(dir, 'huge.json'), 'x'.repeat(LARGEST + 1)) // put there by hand
  writeFileSync(join(dir, 'Notes.json'), '{}')
  assert.deepEqual(models.list().map((m) => m.name), ['ginger'])
  assert.equal(models.read('huge'), null)
})

test('the standard cat stands in for one that is gone', () => {
  const models = createModels(fresh())
  models.save('ginger', '{}')
  const cat = normalize({ look: 'own:ginger', size: 120 })
  assert.equal(cat.look, 'own:ginger')
  assert.equal(models.present(cat), cat)
  models.remove('ginger')
  assert.deepEqual(models.present(cat), { ...DEFAULTS, size: 120 })
  assert.equal(normalize({ look: 'own:../x' }).look, DEFAULTS.look)
  assert.equal(models.present(normalize({ look: 'mixed' })).look, 'mixed')
})

test('a crowd of ones own', () => {
  assert.deepEqual(filesOf('own:ginger'), ['kitty.js'])
  assert.deepEqual(new Set(coatsOf({ look: 'own:ginger', color: '#123456' })), new Set(['ginger']))
})
