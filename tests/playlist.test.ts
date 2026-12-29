import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { playlist, shuffleStation } from '../src/playlist.ts'
test('Vice FM uses five local MP3 files and no repeated tracks in a shuffle cycle or on the boundary', () => {
  let seed = 7239,
    previous = -1
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const first = new Set()
  for (let i = 0; i < 500; i++) {
    const order = shuffleStation(previous, random)
    assert.notEqual(order[0], previous)
    first.add(order[0])
    previous = order[order.length - 1]
    assert.deepEqual([...order].sort(), [0, 1, 2, 3, 4])
  }
  assert.equal(first.size, 5)
  for (const [i, t] of playlist.entries()) {
    assert.equal(t.file, 'track' + (i + 1) + '.mp3')
    assert.ok(readFileSync('public/radio/' + t.file).length > 100000)
  }
})
