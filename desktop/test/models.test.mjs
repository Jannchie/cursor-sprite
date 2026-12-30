import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createModels } from '../main/models.js'
import { LANGS, MODEL_NAMES } from '../shared/words.js'
import { DEFAULTS, isModelName, LARGEST, normalize, SHIPPED, WITH_FRIENDS } from '../shared/characters.js'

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
  for (const name of ['../settings', '..\\settings', 'a/b', 'a.b', 'Ginger', '', '-a', 'a'.repeat(33), 'con', 'com1', 'hachiware-kimera', 'kimera', 'white', null, undefined, 7, ['ginger'], {}]) {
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

test('cats whose file is gone leave, and one always stays', () => {
  const models = createModels(fresh())
  models.save('ginger', '{}')
  const cat = normalize({ cats: ['own:ginger', 'black', 'own:ginger'], size: 120 })
  assert.deepEqual(models.present(cat), cat)
  models.remove('ginger')
  assert.deepEqual(models.present(cat), { ...DEFAULTS, cats: ['black'], size: 120 })
  assert.deepEqual(models.present(normalize({ cats: ['own:ginger'] })).cats, DEFAULTS.cats)
})

test('those that come with the app are there, and give way only to a newer or another one', () => {
  const dir = fresh(), shipped = join(dir, '..', 'shipped')
  mkdirSync(shipped)
  const text = (title, more = '') => `{"name":"siren","title":"${title}","author":"Cursor Sprite","license":"Free"${more}}`
  const at = (file, day) => utimesSync(file, new Date(2026, 0, day), new Date(2026, 0, day))
  writeFileSync(join(shipped, 'siren.json'), text('Siren'))
  writeFileSync(join(shipped, 'stray.json'), '{}')
  at(join(shipped, 'siren.json'), 10)
  const models = createModels(dir, shipped), look = normalize({ cats: ['own:siren'] })
  const ours = [{ name: 'siren', stamp: +new Date(2026, 0, 10), shipped: { title: 'Siren', author: 'Cursor Sprite', license: 'Free' } }]
  assert.deepEqual(models.list(), ours)
  assert.equal(models.read('siren'), text('Siren'))
  models.remove('siren')
  assert.deepEqual(models.present(look), look)

  models.save('siren', text('Siren', ',"v":0'))
  at(join(dir, 'siren.json'), 5) // from the website, long ago
  assert.deepEqual(models.list(), ours)
  assert.equal(models.read('siren'), text('Siren'))
  at(join(dir, 'siren.json'), 15) // brought along since
  assert.equal(models.read('siren'), text('Siren', ',"v":0'))
  assert.equal(models.list()[0].shipped, undefined)
  writeFileSync(join(dir, 'siren.json'), text('My own'))
  at(join(dir, 'siren.json'), 5)
  assert.equal(models.read('siren'), text('My own'))
  models.remove('siren')
  assert.deepEqual(models.list(), ours)
})

test('every one of them is in the repository, named, credited and packed', () => {
  const root = new URL('../../', import.meta.url), pack = readFileSync(new URL('desktop/electron-builder.yml', root), 'utf8')
  assert.deepEqual(pack.match(/filter: \[(.*)\]/)[1].split(', '), SHIPPED.map((n) => `${n}.json`))
  for (const l of Object.keys(LANGS)) assert.deepEqual(Object.keys(MODEL_NAMES[l]).sort(), [...SHIPPED].sort())
  const list = createModels(fresh(), fileURLToPath(new URL('models', root))).list()
  assert.deepEqual(list.map((m) => m.name), SHIPPED)
  for (const { name, shipped } of list) {
    const file = JSON.parse(readFileSync(new URL(`models/${name}.json`, root), 'utf8'))
    assert.deepEqual(shipped, { title: file.title, author: file.author, license: file.license })
    assert.equal(!!file.friends, WITH_FRIENDS.includes(name))
    assert.ok(existsSync(new URL(`site/src/stills/${name}.webp`, root)))
  }
})
