import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addFile, fileSize, uploadDocument } from './documents.ts'

const answer = (status: number, body: unknown) => {
  globalThis.fetch = async () => Response.json(body, { status })
}

test('tells a new file from a file that is already there', async () => {
  answer(201, {})
  assert.equal(await uploadDocument(new File(['%PDF-'], 'a.pdf')), true)
  answer(200, {})
  assert.equal(await uploadDocument(new File(['%PDF-'], 'a.pdf')), false)
})

test('says which book already has the PDF', async () => {
  answer(200, { id: 2, title: 'Dune' })
  await addFile(2, new File(['%PDF-'], 'a.pdf'))
  await assert.rejects(addFile(3, new File(['%PDF-'], 'a.pdf')), /as "Dune"/)
})

test('shows the reason from the server', async () => {
  answer(415, { detail: 'This file is not a PDF.' })
  await assert.rejects(uploadDocument(new File(['x'], 'a.pdf')), /not a PDF/)
})

test('does not send a file that is too large', async () => {
  globalThis.fetch = () => assert.fail('sent')
  const file = { size: 100 * 1024 * 1024 + 1 } as File
  await assert.rejects(uploadDocument(file), /larger than 100 MB/)
})

test('formats file sizes', () => {
  assert.deepEqual([10, 2048, 5_767_168].map(fileSize), ['1 KB', '2 KB', '5.5 MB'])
})
