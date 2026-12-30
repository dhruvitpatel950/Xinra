import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { ChatError, type ConversationSummary, copyText, groupChats, groupSources, recentChats, streamChat } from './chat.ts'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

/** Answer with these bytes, split into pieces of the given size. */
async function ask(text: string, size: number, status = 200) {
  const bytes = new TextEncoder().encode(text)
  const body = new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size))
      controller.close()
    },
  })
  globalThis.fetch = async () => new Response(body, { status })
  let answer = ''
  let error: ChatError | undefined
  let id: number | undefined
  await streamChat(
    { conversation_id: null, content: 'Hello' },
    {
      started: (started) => (id = started),
      token: (piece) => (answer += piece),
      source: ({ page_start }) => (answer += `(page ${page_start})`),
      tool: () => (answer += '(tool)'),
    },
    new AbortController().signal,
  ).catch((e) => (error = e))
  return { id, answer, error: error?.message, retryable: error?.retryable }
}

const token = (text: string) => `event: token\ndata: ${JSON.stringify({ text })}\n\n`
const started = 'event: message_started\ndata: {"conversation_id":7}\n\n'
const completed = 'event: message_completed\ndata: {}\n\n'

test('reads the answer for every possible split', async () => {
  const text = started + token('Hi 👋\n\n') + ': ping\n\n' + token('नमस्ते') + completed
  for (const size of [1, 2, 3, 7, 1000]) {
    assert.deepEqual(await ask(text, size), {
      id: 7,
      answer: 'Hi 👋\n\nनमस्ते',
      error: undefined,
      retryable: undefined,
    })
  }
})

test('reads tools and sources', async () => {
  const tool = 'event: tool_started\ndata: {"name":"search_documents"}\n\n'
  const source = 'event: source\ndata: {"document":"a.pdf","section":null,"page_start":4,"page_end":5}\n\n'
  assert.equal((await ask(tool + source + token('Hi [S1]') + completed, 3)).answer, '(tool)(page 4)Hi [S1]')
})

test('keeps the partial answer and reports an error event', async () => {
  const failed = 'event: error\ndata: {"code":"no_credit","message":"No credit.","retryable":false}\n\n'
  assert.deepEqual(await ask(token('Hi') + failed, 5), {
    id: undefined,
    answer: 'Hi',
    error: 'No credit.',
    retryable: false,
  })
})

test('reports an answer that ends too early', async () => {
  assert.equal((await ask(token('Hi'), 5)).error, 'The answer was interrupted.')
})

test('reports a rejected request', async () => {
  assert.match((await ask('{}', 5, 422)).error!, /error 422/)
})

test('groups chats by day, and pinned chats come first', () => {
  const now = new Date(2026, 11, 29, 0, 30)
  const chat = (title: string, day: number, hour: number, pinned = false): ConversationSummary => ({
    id: 1, title, document_id: null, pinned, updated_at: new Date(2026, 11, day, hour).toISOString(),
  })
  const chats = [chat('a', 29, 0), chat('b', 28, 23), chat('c', 27, 23), chat('d', 22, 0), chat('e', 21, 23), chat('f', 1, 1, true)]
  assert.deepEqual(
    groupChats(chats, now).map(([name, chats]) => [name, ...chats.map(({ title }) => title)]),
    [['Pinned', 'f'], ['Today', 'a'], ['Yesterday', 'b'], ['Last 7 days', 'c', 'd'], ['Older', 'e']],
  )
  assert.deepEqual(groupChats([], now), [])
  assert.deepEqual(
    recentChats(chats, 2).map(([name, chats]) => [name, ...chats.map(({ title }) => title)]),
    [['Pinned', 'f'], ['Recent', 'a', 'b']],
  )
})

test('groups sources by document and chapter, and keeps their numbers', () => {
  const source = (document_id: number, document: string, section: string | null) => ({ document_id, document, section, page_start: 1, page_end: 1 })
  const groups = groupSources([source(1, 'A', 'x'), source(2, 'B', null), source(1, 'A', 'y'), source(1, 'A', 'x')])
  assert.deepEqual(
    groups.map(({ document, chapters }) => [document, ...chapters.map(({ title, items }) => [title, ...items.map(({ number }) => number)])]),
    [['A', ['x', 1, 4], ['y', 3]], ['B', [null, 2]]],
  )
})

test('copies an answer with its sources', () => {
  const source = { document_id: 1, document: 'Habits', section: null, page_start: 4, page_end: 5 }
  assert.equal(copyText('Small [S1]. Not a source [S2].', [source]), 'Small [1]. Not a source [S2].\n\nSources\n1. Habits, pages 4–5')
  assert.equal(copyText('Hi'), 'Hi')
})
