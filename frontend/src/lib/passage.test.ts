import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inPassage } from './passage.ts'

test('finds the lines of a passage, also with other spaces and hyphens', () => {
  const page = ['Chapter 1', 'Before the passage there is a line.', 'Small steps are time-', 'consuming at first, but', 'they', ' work for everybody.', '', 'Then another subject starts here.', '12']
  const passage = 'Small steps are timeconsuming at first, but they  work for everybody.'
  assert.deepEqual(inPassage(page, passage), [false, false, true, true, true, true, false, false, false])
})

test('ignores short text that can be in any sentence', () => {
  assert.deepEqual(inPassage(['the', 'and then'], 'and then the long passage continues with other words'), [false, false])
  assert.deepEqual(inPassage([], 'x'), [])
})
