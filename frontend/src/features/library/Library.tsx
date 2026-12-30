import { useState } from 'react'
import Back from '../../components/Back'
import Owl from '../../components/Owl'
import {
  addWishlistBook,
  changeBook,
  coverUrl,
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
    <main className="mx-auto max-w-[1040px] px-4 py-6 md:px-8 md:py-10">
      <Back to="/agents">Agents</Back>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h1 className="title">Books</h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setAdding(true)} className="button">
            Add to wishlist
          </button>
          <UploadButton disabled={uploading} onFile={upload} />
        </div>
      </div>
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
          <div className="flex flex-wrap items-end justify-between gap-x-4">
            <div role="group" aria-label="Shelf" className="segmented mb-4">
              {Object.entries(filters).map(([value, name]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value as ReadingStatus | 'all')}
                  className="max-md:px-2.5"
                >
                  {name}{' '}
                  <span className="font-normal text-muted tabular-nums">{shelf(value as ReadingStatus | 'all').length}</span>
                </button>
              ))}
            </div>
            {/* The book agent looks over the edge of its shelf. */}
            <Owl mood={uploading ? 'thinking' : 'awake'} coat="bronze" className="mr-6 -mb-5.5 ml-auto size-24" />
          </div>
          {books.length === 0 ? (
            <p className="group-box relative px-4 py-10 text-center text-sm text-muted">
              {filter === 'all' ? 'No books yet' : `No books in ${filters[filter]}`}
            </p>
          ) : (
            <ul className="group-box relative grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-x-5 gap-y-8 p-6 max-md:grid-cols-2 max-md:p-4">
              {books.map((book) => (
                <li key={book.id} className="flex flex-col items-start gap-2.5">
                  <a href={bookPath(book.id)} onClick={follow} className="group w-full">
                    <Cover key={book.status} book={book} />
                    <span className="mt-3 line-clamp-3 text-sm leading-5 font-medium wrap-anywhere underline-offset-4 group-hover:underline">
                      {book.title}
                    </span>
                  </a>
                  <div className="-mt-2 flex-1">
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
          <p className="mx-4 mt-4 max-w-prose text-[13px] leading-5 text-muted">
            The book agent reads and searches these books. It cannot change or delete them, read your notes, or search the
            web. A PDF can have up to 100 MB. It stays on this machine, but Xinra sends its text to OpenAI to make it
            searchable.
          </p>
        </>
      )}
    </main>
  )
}

const cuts = ['0,0 100,0 38,52', '0,0 38,52 0,84', '100,0 38,52 100,70', '38,52 100,70 60,104', '0,84 38,52 60,104', '0,84 60,104 0,140', '100,70 60,104 100,140', '0,140 60,104 100,140']

/** The first page of the PDF. A book without one gets a cover that is cut like the owl. */
function Cover({ book }: { book: Document }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className="relative flex aspect-[5/7] w-full overflow-hidden rounded-l-md rounded-r-xl shadow-field transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none">
      {book.status === 'ready' && !failed ? (
        <img
          src={coverUrl(book.id)}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          className="size-full object-cover object-top"
        />
      ) : (
        <>
          <svg aria-hidden="true" viewBox="0 0 100 140" preserveAspectRatio="none" className="absolute inset-0 size-full">
            {cuts.map((points, index) => {
              const color = `hsl(${(book.id * 137) % 360} ${30 + (index % 3) * 5}% ${36 - index * 2}%)`
              return <polygon key={points} points={points} fill={color} stroke={color} strokeWidth=".5" />
            })}
          </svg>
          <span aria-hidden="true" className="relative m-3.5 line-clamp-6 self-end text-base leading-5 font-semibold wrap-anywhere text-white">
            {book.title}
          </span>
        </>
      )}
    </span>
  )
}

function details({ status, page_count, error_message }: Document): string {
  if (status === 'no_file') return 'No PDF yet'
  if (status === 'uploaded') return 'Waiting'
  if (status === 'processing') return 'Reading the PDF'
  if (status === 'failed') return error_message!
  return page_count === 1 ? '1 page' : `${page_count} pages`
}
