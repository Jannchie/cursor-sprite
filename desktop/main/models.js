import { closeSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { isModelName, keep, LARGEST, ownName, SHIPPED } from '../shared/characters.js'
import { writeWhole } from './write-whole.js'

/** Who made the model in a file, and what it is called there. All of ours begin with it, so the start will do: they are megabytes long. */
function about(file) {
  const start = Buffer.alloc(1024), f = openSync(file, 'r')
  try { readSync(f, start) } finally { closeSync(f) }
  const of = (key) => start.toString().match(new RegExp(`"${key}":"([^"\\\\]*)"`))?.[1] ?? ''
  return { title: of('title'), author: of('author'), license: of('license') }
}

/**
 * The cats people brought along, each the text of its file as it came: `<name>.json` in `dir`.
 * Those that come with the app are in `shipped`, and are never written to.
 */
export function createModels(dir, shipped = null) {
  const path = (name) => join(dir, `${name}.json`)
  const written = (file) => {
    const it = statSync(file, { throwIfNoEntry: false })
    return it?.isFile() && it.size <= LARGEST ? it.mtimeMs : 0
  }
  /**
   * The file a name stands for, and when it was written. An imported one goes before the one that comes with the app, unless
   * it is an older copy of the same: many have these from the website, and would never see a newer one.
   */
  function find(name) {
    if (!isModelName(name)) return null
    const own = { file: path(name), stamp: written(path(name)) }
    const bundled = shipped && SHIPPED.includes(name) ? { file: join(shipped, `${name}.json`), stamp: written(join(shipped, `${name}.json`)), shipped: true } : null
    if (!bundled?.stamp) return own.stamp ? own : null
    if (!own.stamp) return bundled
    const [a, b] = [about(own.file), about(bundled.file)]
    return a.title === b.title && a.author === b.author && own.stamp < bundled.stamp ? bundled : own
  }
  const stamp = (name) => find(name)?.stamp ?? 0
  return {
    stamp,
    /** Those that come with the app, then the imported ones, the oldest first. */
    list() {
      let files = []
      try { files = readdirSync(dir) } catch { /* none yet */ }
      const names = files.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((name) => !SHIPPED.includes(name))
      const all = [...SHIPPED, ...names].map((name) => ({ name, ...find(name) })).filter((m) => m.stamp)
      const [ours, own] = [all.filter((m) => m.shipped), all.filter((m) => !m.shipped).sort((a, b) => a.stamp - b.stamp)]
      return [...ours.map(({ name, stamp, file }) => ({ name, stamp, shipped: about(file) })), ...own.map(({ name, stamp }) => ({ name, stamp }))]
    },
    /** What the page says has been checked, but the page has no say in where or how much is written. */
    save(name, text) {
      if (!isModelName(name)) throw new Error('not a name for a model')
      if (typeof text !== 'string' || !text || Buffer.byteLength(text) > LARGEST) throw new Error('not the text of a model, or too long')
      writeWhole(path(name), text)
      return stamp(name)
    },
    /** Its text, or null. */
    read(name) {
      try { const it = find(name); return it && readFileSync(it.file, 'utf8') } catch { return null }
    },
    remove(name) { if (isModelName(name)) rmSync(path(name), { force: true }) },
    /** The settings without the cats whose file is gone. */
    present(cat) {
      return { ...cat, cats: keep(cat.cats, (look) => !ownName(look) || stamp(ownName(look))) }
    },
  }
}
