import { useState } from 'react'
import Icon from '../../components/Icon'
import {
  addWishlistBook,
  changeBook,
  type Document,
  type ReadingStatus,
  statusNames,
  uploadDocument,
} from '../../lib/documents'
import { bookPath, follow } from '../../lib/navigation'
import { BookForm, StatusSelect, UploadButton } from './controls'
import { useDocuments } from './useDocuments'

const filters = { all: 'All', ...statusNames }

export default function Library() {
  const { documents, error, run } = useDocuments()
  const [filter, setFilter] = useState<ReadingStatus | 'all'>('all')
  const [message, setMessage] = useState('')
  const [uploading, setUploading] = useState(false)
  const [adding, setAdding] = useState(false)

  const shelf = (status: ReadingStatus | 'all') =>
    documents?.filter((book) => status === 'all' || book.reading_status === status) ?? []
  const books = shelf(filter)

  async function upload(file: File) {
    setMessage(`Uploading ${file.name}`)
    setUploading(true)
    let isNew = false
    const done = await run(async () => (isNew = await uploadDocument(file)))
    setMessage(!done ? '' : isNew ? `Saved ${file.name}` : `${file.name} is already in your library`)
    setUploading(false)
  }

  async function add(title: string, author: string) {
    setMessage('')
    if (await run(() => addWishlistBook(title, author))) setAdding(false)
  }

  return (
    <main className="mx-auto max-w-[800px] px-4 py-6 md:px-8 md:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="title">Library</h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setAdding(true)} className="button">
            Add to wishlist
          </button>
          <UploadButton disabled={uploading} onFile={upload} />
        </div>
      </div>
      <p className="mt-1.5 max-w-prose text-sm leading-5 text-soft">
        A PDF can have up to 100 MB. It stays on this machine, but Athena sends its text to OpenAI to make it searchable.
      </p>

      {adding && (
        <div className="group-box mt-4 p-4">
          <BookForm onSave={add} onCancel={() => setAdding(false)} />
        </div>
      )}

      <p role="status" className="mt-3 min-h-5 text-[13px] leading-5 wrap-anywhere text-soft">
        {message}
      </p>
      {error && (
        <div role="alert" className="notice mt-2">
          <p>{error}</p>
          {!documents && (
            <button type="button" onClick={() => run()} className="button">
              Try again
            </button>
          )}
        </div>
      )}

      {!documents ? (
        !error && <p className="text-sm text-soft">Loading</p>
      ) : (
        <>
          <div role="group" aria-label="Shelf" className="mt-2 flex w-fit max-w-full gap-0.5 rounded-lg bg-fill p-0.5">
            {Object.entries(filters).map(([value, name]) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value as ReadingStatus | 'all')}
                className="h-7 cursor-pointer rounded-md px-2.5 text-[13px] text-soft transition-colors hover:text-ink aria-pressed:bg-raised aria-pressed:font-medium aria-pressed:text-ink aria-pressed:shadow-sheet max-md:h-10"
              >
                {name} <span className="text-muted tabular-nums">{shelf(value as ReadingStatus | 'all').length}</span>
              </button>
            ))}
          </div>
          {books.length === 0 ? (
            <p className="group-box mt-3 px-4 py-10 text-center text-sm text-muted">
              {filter === 'all' ? 'No books yet' : `No books in ${filters[filter]}`}
            </p>
          ) : (
            <ul className="group-box mt-3 divide-y divide-line">
              {books.map((book) => (
                <li key={book.id} className="flex items-center gap-3 py-3 pr-3 pl-4">
                  <span className="text-muted">
                    <Icon name="file" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <a
                      href={bookPath(book.id)}
                      onClick={follow}
                      className="text-sm leading-5 font-medium wrap-anywhere underline-offset-4 hover:underline"
                    >
                      {book.title}
                    </a>
                    <p className="mt-0.5 text-[13px] leading-5 wrap-anywhere text-muted tabular-nums">
                      {[book.author, details(book)].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <StatusSelect
                    book={book}
                    onChange={(reading_status) => run(() => changeBook(book.id, { reading_status }))}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  )
}

function details({ status, page_count, error_message }: Document): string {
  if (status === 'no_file') return 'No PDF yet'
  if (status === 'uploaded') return 'Waiting'
  if (status === 'processing') return 'Reading the PDF'
  if (status === 'failed') return error_message!
  return page_count === 1 ? '1 page' : `${page_count} pages`
}
