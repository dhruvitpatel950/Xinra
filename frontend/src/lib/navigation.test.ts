import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bookPath, readBookPath } from './navigation.ts'

const read = (path: string) => {
  const { pathname, search } = new URL(path, 'http://localhost')
  return readBookPath({ pathname, search })
}

test('reads each address that it writes', () => {
  for (const [page, chat, chunk] of [[null, null, null], [12, null, 7], [null, 4, null], [12, 4, 7]]) {
    assert.deepEqual(read(bookPath(3, page, chat, chunk)), { id: 3, page, chat, chunk })
  }
})

test('ignores other screens and wrong numbers', () => {
  for (const path of ['/', '/library', '/library/x', '/chat/3']) assert.equal(read(path), null)
  assert.deepEqual(read('/library/3?page=-1&chat=x'), { id: 3, page: null, chat: null, chunk: null })
})
