import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULTS, isModelName, ownName } from '../shared/cat.js'

export const LARGEST = 8 * 1024 * 1024 // bytes

/** The cats people brought along, each the text of its file as it came: `<name>.json` in `dir`. */
export function createModels(dir) {
  const path = (name) => join(dir, `${name}.json`)
  /** When it was written, or 0 if there is none to be used. */
  function stamp(name) {
    if (!isModelName(name)) return 0
    const it = statSync(path(name), { throwIfNoEntry: false })
    return it?.isFile() && it.size <= LARGEST ? it.mtimeMs : 0
  }
  return {
    stamp,
    /** The oldest first. */
    list() {
      let files = []
      try { files = readdirSync(dir) } catch { /* none yet */ }
      return files.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
        .map((name) => ({ name, stamp: stamp(name) })).filter((m) => m.stamp).sort((a, b) => a.stamp - b.stamp)
    },
    /** What the page says has been checked, but the page has no say in where or how much is written. */
    save(name, text) {
      if (!isModelName(name)) throw new Error('not a name for a model')
      if (typeof text !== 'string' || !text || Buffer.byteLength(text) > LARGEST) throw new Error('not the text of a model, or too long')
      mkdirSync(dir, { recursive: true })
      writeFileSync(`${path(name)}.new`, text)
      renameSync(`${path(name)}.new`, path(name))
      return stamp(name)
    },
    /** Its text, or null. */
    read(name) {
      try { return stamp(name) ? readFileSync(path(name), 'utf8') : null } catch { return null }
    },
    remove(name) { if (isModelName(name)) rmSync(path(name), { force: true }) },
    /** The settings, with the standard cat in place of one whose file is gone. */
    present(cat) {
      const name = ownName(cat.look)
      return name && !stamp(name) ? { ...cat, look: DEFAULTS.look } : cat
    },
  }
}
