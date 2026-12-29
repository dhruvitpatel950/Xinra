import assert from 'node:assert/strict'
import { test } from 'node:test'
import { otherTheme } from './theme.ts'

test('the button switches the theme, and switching back follows the system again', () => {
  assert.equal(otherTheme(false, false), 'dark')
  assert.equal(otherTheme(true, false), null)
  assert.equal(otherTheme(true, true), 'light')
  assert.equal(otherTheme(false, true), null)
})
