import { useEffect, useState } from 'react'
import { bookPath, follow } from '../../lib/navigation'
import { type BookSummary, createSummary, readSummary } from '../../lib/summary'
import Answer from '../chat/Answer'

export default function Summary({ bookId }: { bookId: number }) {
  const [book, setBook] = useState<BookSummary | null>(null)
  const [error, setError] = useState('')

  async function run(action?: () => Promise<unknown>) {
    setError('')
    try {
      await action?.()
      setBook(await readSummary(bookId))
    } catch (e) {
      setError((e as Error).message)
    }
  }
  useEffect(() => void run(), [])

  // Each answer is a new object, so this starts the next wait.
  useEffect(() => {
    if (!book?.running) return
    const timer = setTimeout(async () => {
      const latest = await readSummary(bookId).catch(() => null)
      setBook((shown) => latest ?? (shown && { ...shown }))
    }, 2000)
    return () => clearTimeout(timer)
  }, [book])

  if (!book)
    return error ? (
      <div role="alert" className="notice m-4">
        <p>{error}</p>
        <button type="button" onClick={() => run()} className="button">
          Try again
        </button>
      </div>
    ) : (
      <p className="p-4 text-sm text-soft">Loading</p>
    )

  const done = book.sections.filter(({ summary }) => summary !== null).length
  const chapters = book.sections.filter(({ summary }) => summary)
  const problem = error || (!book.running && book.error)
  const cost = book.estimated_usd !== null && ` and costs about $${Math.max(0.01, book.estimated_usd).toFixed(2)}`

  function createAgain() {
    const question = `Replace this summary with a new one? This sends the full text of the book to ${book!.provider}${cost || ''}.`
    if (confirm(question)) run(() => createSummary(bookId, true))
  }

  return (
    <div className="h-full overflow-y-auto p-4">
      {problem && (
        <div role="alert" className="notice mb-4">
          <p>{problem}</p>
        </div>
      )}
      {book.summary !== null ? (
        <Answer content={book.summary} oneBook />
      ) : book.running ? (
        <p role="status" className="text-sm leading-5 text-soft tabular-nums">
          {done < book.sections.length
            ? `Athena is reading chapter ${done + 1} of ${book.sections.length}.`
            : 'Athena is writing the summary of the book.'}{' '}
          You can leave this page.
        </p>
      ) : (
        <>
          <p className="text-sm leading-5 text-soft">
            Athena can write a compact summary of the book and of each chapter. This sends the{' '}
            {done ? 'text of the missing chapters' : 'full text of the book'} to {book.provider}
            {cost}.
          </p>
          <button type="button" onClick={() => run(() => createSummary(bookId))} className="button mt-3">
            {done ? 'Continue the summary' : 'Create summary'}
          </button>
        </>
      )}
      {chapters.length > 0 && (
        <>
          <h2 className="mt-6 text-[13px] leading-5 font-medium text-soft">Chapters</h2>
          <ol className="mt-2 space-y-4">
            {chapters.map(({ title, page_start, summary }, index) => (
              <li key={index}>
                <a
                  href={bookPath(bookId, page_start)}
                  onClick={follow}
                  className="flex justify-between gap-4 text-sm leading-5 underline-offset-4 hover:underline"
                >
                  <h3 className="min-w-0 font-medium wrap-anywhere">{title}</h3>
                  <span className="shrink-0 text-[13px] text-muted tabular-nums">page {page_start}</span>
                </a>
                <Answer content={summary!} oneBook />
              </li>
            ))}
          </ol>
        </>
      )}
      {book.summary !== null && !book.running && (
        <button type="button" onClick={createAgain} className="button mt-6">
          Create again
        </button>
      )}
    </div>
  )
}
