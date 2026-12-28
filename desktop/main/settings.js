import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { normalize } from '../shared/cat.js'

export function readSettings(file) {
  try {
    return normalize(JSON.parse(readFileSync(file, 'utf8')))
  } catch { // none yet, or broken
    return normalize()
  }
}

export function writeSettings(file, settings) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(`${file}.new`, JSON.stringify(settings, null, 2))
  renameSync(`${file}.new`, file) // so a crash half way leaves the old one
}
