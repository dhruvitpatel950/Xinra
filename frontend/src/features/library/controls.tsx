import { type FormEvent, useRef } from 'react'
import Icon from '../../components/Icon'
import { type Document, type ReadingStatus, statusNames } from '../../lib/documents'

export function StatusSelect({ book, onChange }: { book: Document; onChange: (status: ReadingStatus) => void }) {
  return (
    <select
      value={book.reading_status}
      onChange={(event) => onChange(event.target.value as ReadingStatus)}
      aria-label={`Status of ${book.title}`}
      className="button px-2"
    >
      {Object.entries(statusNames).map(([value, name]) => (
        <option key={value} value={value}>
          {name}
        </option>
      ))}
    </select>
  )
}

export function UploadButton({ disabled, onFile }: { disabled: boolean; onFile: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        onChange={({ target }) => {
          const file = target.files?.[0]
          target.value = '' // so the same file can be chosen again
          if (file) onFile(file)
        }}
        aria-label="PDF file"
        className="hidden"
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={disabled}
        className="button disabled:cursor-not-allowed disabled:text-muted"
      >
        <Icon name="plus" />
        Upload PDF
      </button>
    </>
  )
}

type FormProps = {
  title?: string
  author?: string
  onSave: (title: string, author: string) => void
  onCancel: () => void
}

/** The title and the author, for a new book or to correct them. */
export function BookForm({ title = '', author = '', onSave, onCancel }: FormProps) {
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    onSave(String(data.get('title')), String(data.get('author')))
  }
  const field =
    'mt-1 block h-8 w-full rounded-lg border border-line bg-raised px-2.5 text-sm text-ink outline-none transition-colors focus:border-ink/35 max-md:h-10 max-md:text-base'
  return (
    <form
      onSubmit={save}
      onKeyDown={(event) => event.key === 'Escape' && onCancel()}
      className="flex flex-wrap items-end gap-2"
    >
      <label className="min-w-48 flex-1 text-[13px] text-soft">
        Title
        <input name="title" defaultValue={title} required pattern=".*\S.*" maxLength={300} autoFocus className={field} />
      </label>
      <label className="min-w-40 flex-1 text-[13px] text-soft">
        Author
        <input name="author" defaultValue={author} maxLength={300} className={field} />
      </label>
      <button type="submit" className="button">
        Save
      </button>
      <button type="button" onClick={onCancel} className="button">
        Cancel
      </button>
    </form>
  )
}
