import assert from 'node:assert/strict'
import { test } from 'node:test'

// Whether each thing asked of macOS answers at all. What it says depends on who is at the mouse.
test('macOS answers', { skip: process.platform !== 'darwin' }, async () => {
  const { buttonsDown, buttonsTapped, ctrlDown, hearWheel, secretTyped } = await import('../main/appkit.js')
  assert.ok(buttonsDown() >= 0)
  assert.equal(typeof buttonsTapped(), 'number')
  assert.equal(typeof ctrlDown(), 'boolean')
  assert.equal(typeof secretTyped(), 'boolean')
  assert.equal(typeof hearWheel()(), 'number')
})
