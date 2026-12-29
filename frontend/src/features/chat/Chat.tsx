import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { ChatError, copyText, getConversation, type Message, nameConversation, type Source, streamChat } from '../../lib/chat'
import { type Document, listDocuments } from '../../lib/documents'
import CopyButton from '../../components/CopyButton'
import Icon from '../../components/Icon'
import Owl from '../../components/Owl'
import Answer from './Answer'

const column = 'mx-auto w-full max-w-[720px] px-4'
const roundButton =
  'flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-tint text-on-tint transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:bg-fill-strong disabled:text-muted disabled:opacity-100 max-md:size-11'

function sendOnEnter(event: KeyboardEvent, send: () => void) {
  // isComposing: Enter can also confirm a word in some keyboard languages.
  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
    event.preventDefault()
    send()
  }
}

function greeting() {
  const hour = new Date().getHours()
  return hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening'
}

type Props = {
  name: string
  id: number | null // empty until Xinra saves the first message
  onStarted: (id: number) => void
  onNamed: () => void
  book?: { id: number } // the page of a book: search only this one
  visible?: boolean
}

export default function Chat({ name, id, onStarted, onNamed, book, visible }: Props) {
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(id !== null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<ChatError | null>(null)
  const [searching, setSearching] = useState(false)
  const [happy, setHappy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [scrolledUp, setScrolledUp] = useState(false)
  const [books, setBooks] = useState<Document[]>([])
  const [chosenBook, setChosenBook] = useState<number | null>(null)
  const documentId = book?.id ?? chosenBook ?? undefined
  const [request, setRequest] = useState<AbortController | null>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const followAnswer = useRef(true)
  const lastTop = useRef(0)
  // The last question, until the server has it.
  const unsaved = useRef<{ content: string; edit: boolean } | null>(null)

  function load() {
    if (id === null) return
    setError(null)
    getConversation(id).then(({ messages, document_id }) => {
      setChosenBook(document_id)
      setMessages(messages.filter((message) => message.content))
      setLoading(false)
      if (messages.at(-1)?.status === 'incomplete') {
        setError(new ChatError('This answer is not complete.'))
      }
    }, setError)
  }
  // Only when the chat opens: a new chat gets its ID later, and already shows its messages.
  useEffect(load, [])

  // Each time the chat is visible again, because the library can have new books. Without the list, chat still works.
  useEffect(() => {
    if (visible) listDocuments().then((list) => setBooks(list.filter(({ status }) => status === 'ready')), () => {})
  }, [visible])

  // Follow the answer, unless the user scrolled up to read. Its buttons appear when the request ends.
  useEffect(() => {
    if (followAnswer.current) page.current?.scrollTo(0, page.current.scrollHeight)
  }, [messages, error, request])

  // A new chat replaces this one, so stop an answer that nobody can see.
  useEffect(() => () => request?.abort(), [request])

  // The owl is happy for a moment after each complete answer.
  useEffect(() => {
    if (!happy) return
    const timer = setTimeout(() => setHappy(false), 2500)
    return () => clearTimeout(timer)
  }, [happy])

  async function ask(history: Message[], content: string | null, edit = false) {
    const controller = new AbortController()
    let answer = ''
    let chatId = id
    const sources: Source[] = []
    setSearching(false)
    followAnswer.current = true
    setError(null)
    setHappy(false)
    setEditing(false)
    setRequest(controller)
    setMessages(history)
    try {
      await streamChat(
        { conversation_id: id, content, document_id: documentId, edit },
        {
          started: (startedId) => {
            unsaved.current = null
            chatId = startedId
            onStarted(startedId)
          },
          token: (text) => {
            answer += text
            setSearching(false)
            setMessages([...history, { role: 'assistant', content: answer, sources: [...sources] }])
          },
          source: (source) => sources.push(source),
          tool: () => setSearching(true),
        },
        controller.signal,
      )
      setHappy(true)
      nameConversation(chatId!).then(onNamed, () => {}) // without a name, the first question stays
    } catch (e) {
      setError(e as ChatError)
    }
    setRequest(null)
    input.current?.focus()
  }

  function send(event?: FormEvent) {
    event?.preventDefault()
    const content = draft.trim()
    if (!content || request || loading) return
    setDraft('')
    unsaved.current = { content, edit: false }
    ask([...messages, { role: 'user', content }], content)
  }

  function retry() {
    ask(messages.slice(0, lastQuestion + 1), unsaved.current?.content ?? null, unsaved.current?.edit)
  }

  function edit(content: string) {
    // A question that the server never got is not there to replace.
    unsaved.current = { content, edit: unsaved.current?.edit ?? true }
    ask([...messages.slice(0, lastQuestion), { role: 'user', content }], content, unsaved.current.edit)
  }

  function scrollDown() {
    followAnswer.current = true
    page.current?.scrollTo(0, page.current.scrollHeight)
  }

  const lastQuestion = messages.findLastIndex(({ role }) => role === 'user')
  const empty = messages.length === 0 && !loading
  const waiting = request && (searching || messages.at(-1)?.role === 'user')

  // Only the newest answer can be written again.
  const answer = messages.at(-1)?.role === 'assistant' ? messages.at(-1) : undefined
  const showAnswer = (message: Message) => (
    <section className="group/answer">
      <h2 className="sr-only">Xinra</h2>
      <Answer content={message.content} sources={message.sources} oneBook={!!documentId} />
      {!(request && message === answer) && (
        <div
          className={`mt-2 -ml-2 flex gap-0.5 transition-opacity ${message === answer ? '' : 'group-focus-within/answer:opacity-100 group-hover/answer:opacity-100 pointer-fine:opacity-0'}`}
        >
          <CopyButton name="Copy answer" text={() => copyText(message.content, message.sources)} />
          {message === answer && !error && (
            <button
              type="button"
              onClick={retry}
              aria-label="Answer again. This replaces the answer"
              title="Answer again. This replaces the answer"
              className="icon-button"
            >
              <Icon name="again" />
            </button>
          )}
        </div>
      )}
    </section>
  )
  const mood = request ? 'thinking' : happy ? 'happy' : draft ? 'listening' : 'awake'

  return (
    <div className={`flex h-full flex-col ${empty ? 'justify-center' : ''}`}>
      {empty ? (
        <div className={`${column} pb-7 text-center`}>
          <h2 className="title wrap-break-word">{book ? 'Ask about this book' : `${greeting()}, ${name}`}</h2>
          <p className="mt-2.5 text-base leading-6 text-soft">
            {book
              ? 'I search only this book. Click a source to open its page.'
              : 'Ask me anything, or ask your books. I cannot search the web yet.'}
          </p>
        </div>
      ) : (
        <div
          ref={page}
          onScroll={({ currentTarget: el }) => {
            // Only a move up stops it. A fast answer can also grow by more than this before the event comes.
            if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) followAnswer.current = true
            else if (el.scrollTop < lastTop.current) followAnswer.current = false
            lastTop.current = el.scrollTop
            setScrolledUp(!followAnswer.current)
          }}
          // relative: the hidden headings are absolute, and without it they make the page around the chat longer.
          className="relative flex-1 overflow-y-auto py-8 [scrollbar-gutter:stable_both-edges]"
        >
          <div className={`${column} flex flex-col gap-8`}>
            {loading && !error && (
              <p role="status" className="text-soft">
                Loading
              </p>
            )}

            {messages.map((message, index) =>
              message.role === 'user' ? (
                <section key={index} className="flex flex-col items-end">
                  <h2 className="sr-only">You</h2>
                  {editing && index === lastQuestion ? (
                    <EditQuestion content={message.content} onSave={edit} onCancel={() => setEditing(false)} />
                  ) : (
                    <p className="max-w-[85%] rounded-[21px] rounded-br-md bg-bubble px-4 py-2.5 text-base leading-6 text-white wrap-break-word whitespace-pre-wrap">
                      {message.content}
                    </p>
                  )}
                  {!editing && !request && !loading && index === lastQuestion && (
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      aria-label="Edit question"
                      title="Edit question"
                      className="icon-button mt-1"
                    >
                      <Icon name="edit" />
                    </button>
                  )}
                </section>
              ) : (
                <div key={index}>{showAnswer(message)}</div>
              ),
            )}

            {error && (
              <div
                role="alert"
                className="notice"
              >
                <p>{error.message}</p>
                {error.retryable && (
                  <button type="button" onClick={loading ? load : retry} className="button">
                    Try again
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <p role="status" className="sr-only">
        {request ? 'Xinra is answering.' : !empty && !loading && !error && 'The answer is complete.'}
      </p>

      {!empty && <div aria-hidden="true" className="pointer-events-none relative -mt-6 h-6 bg-linear-to-t from-sheet" />}
      <form onSubmit={send} className={`${column} pb-4`}>
        {/* The owl sits on the message box, and says there what it does. */}
        <div className={`flex items-end gap-3 ${empty ? 'justify-center' : 'pl-5'}`}>
          <Owl mood={mood} coat={book ? 'bronze' : 'steel'} className={`shrink-0 ${empty ? '-mb-7 size-32' : '-mb-3.5 size-16'}`} />
          {waiting && (
            <p className="pb-2.5 text-sm text-soft">
              {searching ? (documentId ? 'Searching this book' : 'Searching your books') : 'Thinking'}
            </p>
          )}
          {scrolledUp && !empty && (
            <button
              type="button"
              onClick={scrollDown}
              aria-label="Go to the latest message"
              title="Go to the latest message"
              className="icon-button mb-2 ml-auto rounded-full border border-line bg-raised shadow-field"
            >
              <Icon name="down" />
            </button>
          )}
        </div>
        <div className="relative flex items-end gap-2 rounded-[26px] border border-line bg-raised p-2 shadow-field transition-colors focus-within:border-tint/50">
          <textarea
            ref={input}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => sendOnEnter(event, send)}
            aria-label="Message to Xinra"
            placeholder={book ? 'Ask this book' : 'Message Xinra'}
            autoFocus={!book}
            rows={1}
            maxLength={50000}
            className="field-sizing-content max-h-48 min-h-9 flex-1 resize-none bg-transparent px-3 py-1.5 text-base leading-6 max-md:py-2.5 outline-none placeholder:text-muted"
          />
          {request ? (
            <button type="button" onClick={() => request.abort()} aria-label="Stop" title="Stop" className={roundButton}>
              <Icon name="stop" />
            </button>
          ) : (
            <button type="submit" disabled={!draft.trim() || loading} aria-label="Send" title="Send" className={roundButton}>
              <Icon name="send" />
            </button>
          )}
        </div>
        {!book && empty && books.length > 0 && (
          <label className="mt-3 flex items-center justify-center gap-2 text-[13px] text-soft">
            Search in
            <select
              value={chosenBook ?? ''}
              onChange={({ target }) => setChosenBook(Number(target.value) || null)}
              className="button min-w-0 max-w-72 truncate px-3 text-ink"
            >
              <option value="">All books</option>
              {books.map(({ id, title }) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>
          </label>
        )}
        {!book && !empty && chosenBook && (
          <p className="mt-2.5 truncate text-center text-xs text-soft">
            This chat searches only {books.find(({ id }) => id === chosenBook)?.title ?? 'one book'}
          </p>
        )}
        <p className="mt-2.5 text-center text-xs text-muted">
          Your messages, and the passages Xinra finds for them, go to an online AI provider. Xinra can make mistakes.
        </p>
      </form>
    </div>
  )
}

function EditQuestion({ content, onSave, onCancel }: { content: string; onSave: (content: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(content)
  const save = () => draft.trim() && onSave(draft.trim())
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
      className="w-full rounded-[18px] border border-line bg-raised p-2"
    >
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onCancel()
          sendOnEnter(event, save)
        }}
        aria-label="Your question"
        autoFocus
        onFocus={({ target }) => target.setSelectionRange(target.value.length, target.value.length)}
        maxLength={50000}
        className="field-sizing-content block max-h-48 min-h-8 w-full resize-none bg-transparent px-2 py-1 text-[15px] leading-6 outline-none max-md:text-base"
      />
      <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
        <span className="mr-auto pl-2 text-xs text-muted">This replaces the last answer.</span>
        <button type="button" onClick={onCancel} className="button">
          Cancel
        </button>
        <button type="submit" disabled={!draft.trim()} className="button disabled:cursor-not-allowed disabled:text-muted">
          Send
        </button>
      </div>
    </form>
  )
}
