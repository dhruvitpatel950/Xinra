import { api } from './api.ts'

export type Source = {
  chunk_id?: number | null // empty in old answers
  document_id: number
  document: string
  section: string | null
  page_start: number
  page_end: number
}
/** [S1] in the content is the first source. */
export type Message = { role: 'user' | 'assistant'; content: string; sources?: Source[] }
/** With a document ID, it is the chat of one book. */
export type ConversationSummary = { id: number; title: string; document_id: number | null; pinned: boolean; updated_at: string }
export type Conversation = ConversationSummary & {
  messages: (Message & { status: 'complete' | 'incomplete' })[]
  answering: boolean // Xinra writes an answer now
}

export class ChatError extends Error {
  retryable: boolean

  constructor(message: string, retryable = true) {
    super(message)
    this.retryable = retryable
  }
}

async function request(path: string, options?: RequestInit): Promise<Response> {
  const response = await api(`/api/v1/conversations${path}`, options).catch(() => null)
  if (response?.status === 404) throw new ChatError('This chat does not exist.', false)
  if (!response?.ok) throw new ChatError('Xinra is not available. Check that it is running.')
  return response
}

/** With a query, only the chats that have it in the title or in a message. */
export const listConversations = async (query = ''): Promise<ConversationSummary[]> =>
  (await request(query && `?query=${encodeURIComponent(query)}`)).json()
export const getConversation = async (id: number): Promise<Conversation> =>
  (await request(`/${id}`)).json()
export const deleteConversation = (id: number) => request(`/${id}`, { method: 'DELETE' })
/** Let Xinra name the chat by its subject. The server keeps a title that the user wrote. */
export const nameConversation = (id: number) => request(`/${id}/title`, { method: 'POST' })
export const changeConversation = (id: number, change: { title?: string; pinned?: boolean }) =>
  request(`/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
  })

/** Put the chats under headings, by the days of this computer. The order in a group stays. */
export function groupChats(chats: ConversationSummary[], now = new Date()): [string, ConversationSummary[]][] {
  const daysAgo = (days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days)
  const heading = ({ pinned, updated_at }: ConversationSummary) => {
    const used = new Date(updated_at)
    if (pinned) return 'Pinned'
    if (used >= daysAgo(0)) return 'Today'
    if (used >= daysAgo(1)) return 'Yesterday'
    return used >= daysAgo(7) ? 'Last 7 days' : 'Older'
  }
  return ['Pinned', 'Today', 'Yesterday', 'Last 7 days', 'Older']
    .map((name): [string, ConversationSummary[]] => [name, chats.filter((chat) => heading(chat) === name)])
    .filter(([, chats]) => chats.length > 0)
}

/** The short list of the sidebar. "All chats" shows the rest. */
export function recentChats(chats: ConversationSummary[], count = 7): [string, ConversationSummary[]][] {
  const lists: [string, ConversationSummary[]][] = [
    ['Pinned', chats.filter(({ pinned }) => pinned)],
    ['Recent', chats.filter(({ pinned }) => !pinned).slice(0, count)],
  ]
  return lists.filter(([, chats]) => chats.length > 0)
}

export const pages = ({ page_start, page_end }: Source) =>
  page_start === page_end ? `page ${page_start}` : `pages ${page_start}–${page_end}`

/** Put the sources under their documents and chapters. Each one keeps its number from the answer. */
export function groupSources(sources: Source[]) {
  const numbered = sources.map((source, index) => ({ number: index + 1, source }))
  return [...Map.groupBy(numbered, ({ source }) => source.document_id).values()].map((items) => ({
    document: items[0].source.document,
    chapters: [...Map.groupBy(items, ({ source }) => source.section)].map(([title, items]) => ({ title, items })),
  }))
}

/** The answer as text for another program, with its sources. */
export function copyText(content: string, sources: Source[] = []): string {
  const text = content.replace(/\[S(\d+)\]/g, (all, n) => (sources[n - 1] ? `[${n}]` : all))
  const list = sources.map((source, index) => `${index + 1}. ${source.document}, ${pages(source)}`)
  return list.length ? `${text}\n\nSources\n${list.join('\n')}` : text
}

type OnEvent = {
  started: (conversationId: number) => void
  token: (text: string) => void
  source: (source: Source) => void
  tool: () => void
}

/**
 * Send a message, and call a function for each event of the answer.
 * The answer continues on the server when the signal stops this request. stopAnswer ends it.
 * Without an ID, Xinra starts a new conversation. A document ID limits it to one book. Without content, it answers the last question again. An edit replaces the last question.
 */
export const streamChat = (
  message: { conversation_id: number | null; content: string | null; document_id?: number; edit?: boolean },
  on: OnEvent,
  signal: AbortSignal,
) =>
  readAnswer(
    '/api/v1/chat',
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(message), signal },
    on,
    signal,
  )

/** Show an answer that Xinra writes now, from its start. */
export const followAnswer = (id: number, on: OnEvent, signal: AbortSignal) =>
  readAnswer(`/api/v1/chat/${id}`, { signal }, on, signal)

export const stopAnswer = (id: number) => api(`/api/v1/chat/${id}/stop`, { method: 'POST' })

async function readAnswer(path: string, options: RequestInit, on: OnEvent, signal: AbortSignal): Promise<void> {
  let completed = false
  try {
    const response = await api(path, options)
    if (!response.ok || !response.body) {
      throw new ChatError(`Xinra could not accept the message (error ${response.status}).`)
    }

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const blocks = (buffer + value).split('\n\n')
      // The last block can be incomplete, so keep it for the next read.
      buffer = blocks.pop()!
      for (const block of blocks) {
        const event = block.match(/^event: (.*)$/m)?.[1]
        const data = block.match(/^data: (.*)$/m)?.[1]
        if (!event || !data) continue // a keep-alive comment
        const payload = JSON.parse(data)
        if (event === 'message_started') on.started(payload.conversation_id)
        if (event === 'token') on.token(payload.text)
        if (event === 'source') on.source(payload)
        if (event === 'tool_started') on.tool()
        if (event === 'error') throw new ChatError(payload.message, payload.retryable)
        if (event === 'message_completed') completed = true
      }
    }
  } catch (error) {
    if (signal.aborted) throw new ChatError('You stopped the answer.')
    if (error instanceof ChatError) throw error
    throw new ChatError('Xinra is not available. Check that it is running.')
  }
  if (!completed) throw new ChatError('The answer was interrupted.')
}
