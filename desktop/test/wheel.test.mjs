import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createWheel, turnIn } from '../main/wheel.js'

function report({ type = 0, flags = 0x0400, data = 0 }) {
  const raw = Buffer.alloc(48)
  raw.writeUInt32LE(type, 0)
  raw.writeUInt16LE(flags, 28)
  raw.writeInt16LE(data, 30)
  return raw
}

test('only a wheel turn of a mouse counts', () => {
  assert.equal(turnIn(report({ data: 120 })), 120)
  assert.equal(turnIn(report({ data: -240 })), -240)
  assert.equal(turnIn(report({ flags: 0, data: 120 })), 0) // a move
  assert.equal(turnIn(report({ flags: 0x0800, data: 120 })), 0) // sideways
  assert.equal(turnIn(report({ type: 1, data: 120 })), 0) // a keyboard
})

test('turns add up until they are taken, down being positive', () => {
  const wheel = createWheel()
  assert.deepEqual(wheel.take(), { deltaY: 0, ctrl: false })
  wheel.add(-120, false)
  wheel.add(-60, false)
  assert.deepEqual(wheel.take(), { deltaY: 150, ctrl: false })
  assert.equal(wheel.take().deltaY, 0)
  wheel.add(120, false)
  assert.equal(wheel.take().deltaY, -100)
})

test('scrolling and zooming are kept apart', () => {
  const wheel = createWheel()
  wheel.add(-120, false)
  wheel.add(-120, true)
  assert.deepEqual(wheel.take(), { deltaY: 100, ctrl: true })
})
