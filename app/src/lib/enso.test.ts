import assert from 'node:assert/strict'
import { test } from 'node:test'
import { enso, share } from './enso.ts'

test('a day is painted by its share of habits, never past the end', () => {
  assert.equal(share(0, 5), 0)
  assert.equal(share(2, 5), 0.4)
  assert.equal(share(6, 5), 1)
  assert.equal(share(0, 0), 0)
})

test('an enso stays open, tapers, and fits its box at every size', () => {
  for (const [size, width] of [[18, 1.5], [36, 2], [130, 3.4], [240, 4.4]]) {
    const e = enso(size, width)
    assert.ok(e.turn > 330 && e.turn < 352, `gap at ${size}`)
    assert.ok(e.land > width)
    assert.equal(e.upTo(0), '')
    const n = [...e.upTo(1).split('a')[0].matchAll(/-?[\d.]+/g)].map(Number)
    assert.ok(Math.min(...n) >= 0 && Math.max(...n) <= size, `inside at ${size}`)
  }
})
