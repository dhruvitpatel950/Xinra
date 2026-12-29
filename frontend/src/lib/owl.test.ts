import assert from 'node:assert/strict'
import { test } from 'node:test'
import { facets, type Mood, pose } from './owl.ts'

test('the right half of the owl mirrors the left half', () => {
  const [left, right] = [facets.slice(0, 11), facets.slice(11)]
  assert.deepEqual(right.map(({ points }) => points.map(([x, y]) => [100 - x, y])), left.map(({ points }) => points))
})

test('the pupils stay inside the eyes in each mood', () => {
  for (const mood of ['awake', 'listening', 'thinking', 'happy'] as Mood[]) {
    for (let seconds = 0; seconds < 4; seconds += 0.1) {
      const { x, y, pupil } = pose(mood, seconds, [0.6, -0.8])
      assert.ok(Math.hypot(x, y) * (1 - pupil) * 0.8 + pupil <= 1, `${mood} at ${seconds}`)
    }
  }
})
