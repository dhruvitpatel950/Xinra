import { lazy, Suspense, useEffect, useState } from 'react'
import Back from '../../components/Back'
import Icon from '../../components/Icon'
import {
  addFile,
  changeBook,
  deleteDocument,
  type Document,
  fileSize,
  isWaiting,
  retryDocument,
} from '../../lib/documents'
import { bookPath, follow } from '../../lib/navigation'
import Chat from '../chat/Chat'
import { BookForm, StatusSelect, UploadButton } from './controls'
import Notes from './Notes'
import type { Quote } from './Reader'
import Summary from './Summary'
import { useDocuments } from './useDocuments'

const Reader = lazy(() => import('./Reader')) // it is large, and only this page needs it

/** A new visit opens the page again, also if it is the same page. A new chat number opens another chat. */
export type OpenBook = {
  id: number
  page: number | null
  chunk: number | null // the passage to mark on the page
  visit: number
  chat: { number: number; id: number | null }
}

type Side = 'chat' | 'summary' | 'notes'

type Props = {
  open: OpenBook
  name: string
  onNewChat: () => void
  onStarted: (chatId: number) => void
  onNamed: () => void
  onDeleted: () => void
}

export default function Book({ open, name, onNewChat, onStarted, onNamed, onDeleted }: Props) {
  const { id, page, chunk, visit, chat } = open
  const { documents, error, run } = useDocuments()
  const [editing, setEditing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [showPdf, setShowPdf] = useState(!!page) // only for small screens, the others always show it
  const [selected, setSelected] = useState<Side | null>(null)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [shown, setShown] = useState(page) // the page in the reader
  const book = documents?.find((document) => document.id === id)
  const side = selected ?? (book?.status === 'no_file' ? 'notes' : 'chat')

  // Keep the page and the chat in the address, so a refresh does not lose them.
  useEffect(() => history.replaceState(null, '', bookPath(id, shown, chat.id)), [id, shown, chat.id])
  useEffect(() => {
    setShown(page)
    if (page) setShowPdf(true)
  }, [page, visit])
  // Show a chat that the user opened in the list of chats.
  useEffect(() => {
    if (chat.id) setSelected('chat')
  }, [chat.id])

  function openSide(side: Side) {
    setSelected(side)
    setShowPdf(false)
  }

  function use(quote: Quote) {
    setQuote(quote)
    openSide(quote.to)
  }

  async function remove({ title }: Document) {
    if (!confirm(`Delete "${title}"? This also deletes its PDF, its summary, its chats, and your notes. You cannot undo this.`)) return
    if (await run(() => deleteDocument(id))) onDeleted()
  }

  async function upload(file: File) {
    setUploading(true)
    await run(() => addFile(id, file))
    setUploading(false)
  }

  async function save(title: string, author: string) {
    if (await run(() => changeBook(id, { title, author }))) setEditing(false)
  }

  const back = <Back to="/library">Books</Back>
  const notice = error && (
    <div role="alert" className="notice mt-3">
      <p>{error}</p>
      {!documents && (
        <button type="button" onClick={() => run()} className="button">
          Try again
        </button>
      )}
    </div>
  )

  if (!book)
    return (
      <main className="p-4 md:px-6">
        {back}
        {notice || <p className="mt-3 text-sm text-soft">{documents ? 'This book does not exist.' : 'Loading'}</p>}
      </main>
    )

  return (
    <main className="flex h-full flex-col">
      <header className="shrink-0 border-b border-line px-4 py-3 md:px-6">
        {back}
        {editing ? (
          <div className="mt-2">
            <BookForm title={book.title} author={book.author} onSave={save} onCancel={() => setEditing(false)} />
          </div>
        ) : (
          <div className="mt-0.5 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="min-w-0 flex-1 basis-60">
              <h1 className="text-[22px] leading-7 font-semibold tracking-[-0.02em] wrap-anywhere">{book.title}</h1>
              <p className="mt-0.5 text-[13px] leading-5 wrap-anywhere text-muted tabular-nums">
                {[
                  book.author,
                  book.page_count && (book.page_count === 1 ? '1 page' : `${book.page_count} pages`),
                  book.file_size && fileSize(book.file_size),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {book.status === 'ready' && book.reading_status === 'wishlist' && (
                <button type="button" onClick={() => run(() => changeBook(id, { reading_status: 'ongoing' }))} className="main-button">
                  Start reading
                </button>
              )}
              <StatusSelect
                book={book}
                onChange={(reading_status) => run(() => changeBook(id, { reading_status }))}
              />
              <button type="button" onClick={() => setEditing(true)} className="button">
                Edit
              </button>
              <button
                type="button"
                onClick={() => remove(book)}
                aria-label={`Delete ${book.title}`}
                title="Delete"
                className="icon-button"
              >
                <Icon name="delete" />
              </button>
            </div>
          </div>
        )}
        {notice}
      </header>

      <div role="group" aria-label="View" className="segmented m-2 shrink-0 lg:hidden">
        <Tab name="Chat" pressed={!showPdf && side === 'chat'} onClick={() => openSide('chat')} />
        <Tab name="Summary" pressed={!showPdf && side === 'summary'} onClick={() => openSide('summary')} />
        <Tab name="Notes" pressed={!showPdf && side === 'notes'} onClick={() => openSide('notes')} />
        <Tab name="PDF" pressed={showPdf} onClick={() => setShowPdf(true)} />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className={`flex min-w-0 flex-1 ${showPdf ? '' : 'max-lg:hidden'}`}>
          {book.status === 'no_file' ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4 text-center">
              <p className="max-w-sm text-sm leading-5 text-soft">
                This book has no PDF yet. Add one to read it here and to ask questions about it.
              </p>
              <UploadButton disabled={uploading} onFile={upload} />
            </div>
          ) : (
            <Suspense fallback={<p role="status" className="m-auto text-sm text-soft">Opening the book</p>}>
              <Reader
                book={book}
                page={page ?? book.current_page ?? 1}
                visit={visit}
                chunk={chunk}
                onPage={setShown}
                onQuote={use}
              />
            </Suspense>
          )}
        </div>
        <div
          className={`flex min-w-0 flex-col border-line max-lg:flex-1 lg:w-[380px] lg:border-l ${showPdf ? 'max-lg:hidden' : ''}`}
        >
          <div role="group" aria-label="Side" className="segmented m-2 shrink-0 max-lg:hidden">
            <Tab name="Chat" pressed={side === 'chat'} onClick={() => openSide('chat')} />
            <Tab name="Summary" pressed={side === 'summary'} onClick={() => openSide('summary')} />
            <Tab name="Notes" pressed={side === 'notes'} onClick={() => openSide('notes')} />
          </div>
          {/* All stay in the page, so an answer and an unsaved note are not lost. */}
          <section
            aria-label="Chat about this book"
            className={`min-h-0 flex-1 flex-col ${side === 'chat' ? 'flex' : 'hidden'}`}
          >
            {book.status === 'ready' ? (
              <>
                {chat.id && (
                  <div className="flex shrink-0 justify-end border-b border-line px-2 pb-1.5">
                    <button type="button" onClick={onNewChat} className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-tint hover:bg-fill max-md:h-11">
                      <Icon name="compose" />
                      New chat about this book
                    </button>
                  </div>
                )}
                <div className="min-h-0 flex-1">
                  <Chat key={chat.number} name={name} id={chat.id} book={book} onStarted={onStarted} onNamed={onNamed} quote={quote?.to === 'chat' ? quote : null} />
                </div>
              </>
            ) : (
              <div className="p-4 text-sm leading-5 text-soft">
                {book.status === 'no_file' ? (
                  <p>Add the PDF of this book to ask questions about it.</p>
                ) : isWaiting(book) ? (
                  <p role="status">Xinra is reading this PDF. You can ask about it when this is finished.</p>
                ) : (
                  <div className="notice">
                    <p>{book.error_message}</p>
                    <button type="button" onClick={() => run(() => retryDocument(id))} className="button">
                      Try again
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
          <section aria-label="Summary" className={`min-h-0 flex-1 ${side === 'summary' ? '' : 'hidden'}`}>
            {book.status === 'ready' ? (
              <Summary bookId={id} />
            ) : (
              <p className="p-4 text-sm leading-5 text-soft">
                Xinra can summarize this book after it has read the PDF.
              </p>
            )}
          </section>
          <section aria-label="Notes" className={`min-h-0 flex-1 ${side === 'notes' ? '' : 'hidden'}`}>
            <Notes book={book} page={(book.file_size && (shown ?? book.current_page)) || undefined} quote={quote?.to === 'notes' ? quote : null} />
          </section>
        </div>
      </div>
    </main>
  )
}

function Tab({ name, pressed, onClick }: { name: string; pressed: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="flex-1"
    >
      {name}
    </button>
  )
}
