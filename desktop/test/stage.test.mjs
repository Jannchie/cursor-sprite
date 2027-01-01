import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bounds, createStage, monitorAt, restFor, windowOver, windowRound } from '../ui/stage.js'

const left = { x: -1920, y: 200, w: 1920, h: 1080, scale: 1 }
const main = { x: 0, y: 0, w: 3840, h: 2160, scale: 1.5 }
const both = [main, left]
const VIEW = { w: 3.1, h: 2.85, x: 1.55, y: 2.1 }

test('the stage spans monitors left of and above the primary one', () => {
  assert.deepEqual(bounds(both), { x: -1920, y: 0, w: 5760, h: 2160 })
  const stage = createStage(both, 1.5)
  assert.equal(stage.width, 3840)
  assert.deepEqual(stage.fromScreen(-1920, 0), [0, 0])
  assert.deepEqual(stage.toScreen(...stage.fromScreen(123, 456)), [123, 456])
})

test('a point belongs to its monitor, or to the nearest one', () => {
  assert.equal(monitorAt(both, -1, 500), left)
  assert.equal(monitorAt(both, 0, 500), main)
  assert.equal(monitorAt(both, -900, 10), left)
})

test('the window keeps its size in inches, and holds the feet at one spot', () => {
  const at = (scale) => {
    const stage = createStage(both, scale), feet = stage.fromScreen(600, 700)
    const { rect, corner } = windowRound(stage, VIEW, 80, ...feet)
    return { rect, inside: [0, 1].map((i) => rect[i] + (feet[i] - corner[i]) * scale) }
  }
  const [a, b] = [at(1), at(1.5)]
  assert.ok(Math.abs(b.rect[2] / a.rect[2] - 1.5) < 0.01)
  for (const { inside } of [a, b]) {
    assert.ok(Math.abs(inside[0] - 600) <= 0.5)
    assert.ok(Math.abs(inside[1] - 700) <= 0.5)
  }
})

test('several cats get every monitor of the same scale', () => {
  const third = { x: 3840, y: 0, w: 2560, h: 1440, scale: 1.5 }
  const stage = createStage([...both, third], 1.5)
  const { rect, corner } = windowOver(stage, [...both, third])
  assert.deepEqual(rect, [0, 0, 6400, 2159])
  assert.deepEqual(stage.toScreen(...corner), [0, 0])
})

test('frames slow down only when nothing is going on, for any cat', () => {
  const sit = { clip: 'sit', mode: 'free', speed: 0 }, sleep = { ...sit, clip: 'sleep' }
  assert.equal(restFor([sit], 100), 0)
  assert.ok(restFor([sit], 5000) > 0)
  assert.ok(restFor([sleep, sit], 30000) > 0)
  assert.equal(restFor([sleep, { ...sit, clip: 'walk', speed: 90 }], 5000), 0)
  assert.equal(restFor([{ ...sit, mode: 'startle' }], 5000), 0)
  assert.ok(restFor([{ ...sit, clip: 'hide', mode: 'away' }], 5000) > 0)
  assert.equal(restFor([{ ...sit, clip: null, mode: 'away' }], 5000), 0)
})

test('the window round a cat shows the stage on whole pixels at any scale', () => {
  for (const scale of [1, 1.25, 1.5, 1.75]) {
    const stage = createStage([{ ...main, scale }], scale)
    const { rect, corner } = windowRound(stage, VIEW, 85.7, 700.37, 500.81)
    for (const [i, v] of stage.toScreen(...corner).entries()) assert.ok(Math.abs(v - rect[i]) < 1e-6)
    assert.ok(rect.every(Number.isInteger))
  }
})

test('on macOS the desktop is in points, whatever pixels a monitor has', () => {
  const retina = { x: 0, y: 0, w: 1512, h: 982, scale: 1, ratio: 2 }, beside = { x: 1512, y: 0, w: 1920, h: 1080, scale: 1, ratio: 1 }
  const stage = createStage([retina, beside], retina.scale, retina.ratio)
  assert.equal(stage.ratio, 2)
  assert.deepEqual(stage.fromScreen(1600, 40), [1600, 40])
  // Several cats keep to the monitor they are on.
  const { rect, corner } = windowOver(stage, [beside])
  assert.deepEqual(rect, [1512, 0, 1920, 1079])
  assert.deepEqual(corner, [1512, 0])
})
