import type { Quote } from './Reader'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import Icon from '../../components/Icon'
import type { Document } from '../../lib/documents'
import { bookPath, follow } from '../../lib/navigation'
import { addNote, changeNote, deleteNote, listNotes, type NewNote, type Note } from '../../lib/notes'

type Props = {
  book: Document
  page?: number // the page that the reader shows
  quote?: Quote | null // text of the book, for a new note
}

export default function Notes({ book, page, quote }: Props) {
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<number | null>(null)

  /** Do something, then load the notes again. Return false after an error, so no text is lost. */
  async function run(action?: () => Promise<unknown>): Promise<boolean> {
    setError('')
    let done = false
    try {
      await action?.()
      done = true
      setNotes(await listNotes(book.id))
    } catch (e) {
      setError((e as Error).message)
    }
    return done
  }
  useEffect(() => void run(), [])

  async function change(id: number, note: NewNote) {
    const done = await run(() => changeNote(book.id, id, note))
    if (done) setEditing(null)
    return done
  }

  function remove(id: number) {
    if (confirm('Delete this note? You cannot undo this.')) run(() => deleteNote(book.id, id))
  }

  return (
    <div className="h-full overflow-y-auto p-4">
      <NoteForm label="New note" draftKey={`note-of-book-${book.id}`} page={page} quote={quote} pageCount={book.page_count} onSave={(note) => run(() => addNote(book.id, note))} />
      {error && (
        <div role="alert" className="notice mt-3">
          <p>{error}</p>
          {!notes && (
            <button type="button" onClick={() => run()} className="button">
              Try again
            </button>
          )}
        </div>
      )}
      {!notes ? (
        !error && <p className="mt-4 text-sm text-soft">Loading</p>
      ) : notes.length === 0 ? (
        <p className="mt-6 text-center text-sm text-muted">No notes yet</p>
      ) : (
        <ul className="group-box mt-4 divide-y divide-line">
          {notes.map((note) => (
            <li key={note.id} className="p-3">
              {editing === note.id ? (
                <NoteForm
                  label="Edit note"
                  draftKey={`note-${note.id}`}
                  note={note}
                  pageCount={book.page_count}
                  onSave={(changed) => change(note.id, changed)}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <>
                  <p className="text-sm leading-5 wrap-anywhere whitespace-pre-wrap">{note.text}</p>
                  <div className="mt-1.5 flex items-center gap-1 text-[13px] text-muted">
                    <span className="flex-1 tabular-nums">
                      {note.page &&
                        (book.file_size ? (
                          <a
                            href={bookPath(book.id, note.page)}
                            onClick={follow}
                            className="underline-offset-4 hover:text-ink hover:underline"
                          >
                            Page {note.page}
                          </a>
                        ) : (
                          `Page ${note.page}`
                        ))}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditing(note.id)}
                      className="h-8 cursor-pointer rounded-lg px-2 transition-colors hover:bg-fill hover:text-ink max-md:h-10"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(note.id)}
                      aria-label="Delete note"
                      title="Delete"
                      className="icon-button"
                    >
                      <Icon name="delete" />
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

type FormProps = {
  label: string
  draftKey: string
  note?: Note
  page?: number
  quote?: Quote | null
  pageCount: number | null
  onSave: (note: NewNote) => Promise<boolean>
  onCancel?: () => void
}

function NoteForm({ label, draftKey, note, page: currentPage, quote, pageCount, onSave, onCancel }: FormProps) {
  // The browser keeps a note until it is saved, so it is not lost when you leave the page.
  const [draft] = useState(() => JSON.parse(localStorage.getItem(draftKey) ?? 'null') as { text: string; page: string } | null)
  const [text, setText] = useState(draft?.text ?? note?.text ?? '')
  const [page, setPage] = useState(draft?.page ?? String(note?.page ?? ''))
  const [saving, setSaving] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (text === (note?.text ?? '') && page === String(note?.page ?? '')) localStorage.removeItem(draftKey)
    else localStorage.setItem(draftKey, JSON.stringify({ text, page }))
  }, [text, page])

  useEffect(() => {
    if (!quote) return
    setText((text) => `${text && `${text}\n\n`}“${quote.text}”\n`)
    setPage((page) => page || String(quote.page))
    field.current?.focus()
  }, [quote])

  function write(next: string) {
    // A new note is about the page that you read. You can still change it.
    if (!note && !text && !page && currentPage) setPage(String(currentPage))
    if (!note && !next) setPage('')
    setText(next)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    const done = await onSave({ text, page: Number(page) || null })
    setSaving(false)
    if (done) localStorage.removeItem(draftKey)
    if (done && !note) {
      setText('')
      setPage('')
    }
  }

  const style =
    'rounded-xl border border-line bg-raised text-sm text-ink outline-none transition-colors placeholder:text-muted focus:border-tint max-md:text-base'
  return (
    <form onSubmit={save}>
      <textarea
        ref={field}
        value={text}
        onChange={(event) => write(event.target.value)}
        aria-label={label}
        placeholder="Write a note"
        autoFocus={!!note}
        maxLength={20000}
        className={`${style} field-sizing-content block max-h-80 min-h-20 w-full resize-none px-3 py-2 leading-5`}
      />
      <div className="mt-2 flex items-center gap-2">
        <label className="flex flex-1 items-center gap-2 text-[13px] text-soft">
          Page
          <input
            type="number"
            value={page}
            onChange={(event) => setPage(event.target.value)}
            min={1}
            max={pageCount ?? 100000}
            placeholder="Optional"
            className={`${style} h-8 w-24 px-2 tabular-nums max-md:h-10`}
          />
        </label>
        {onCancel && (
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem(draftKey)
              onCancel()
            }}
            className="button"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={!text.trim() || saving}
          className="button disabled:cursor-not-allowed disabled:text-muted"
        >
          Save
        </button>
      </div>
    </form>
  )
}
