import { useEffect, useState } from 'react'
import type { ConversationSummary } from '../../lib/chat'
import { type Document, listDocuments, lastRead } from '../../lib/documents'
import { bookPath, follow } from '../../lib/navigation'
import { latestNote } from '../../lib/notes'

type Props = {
  visible: boolean
  lastChat?: ConversationSummary
}

/** Where you stopped. Each part of Xinra has one card of the same size, so no agent looks like the main one. */
export default function Home({ visible, lastChat }: Props) {
  const [book, setBook] = useState<Document>()
  const [note, setNote] = useState<Awaited<ReturnType<typeof latestNote>>>(null)

  // Each time, because the book page changes them. Without them, chat still works.
  useEffect(() => {
    if (!visible) return
    listDocuments().then((books) => setBook(lastRead(books)), () => {})
    latestNote().then(setNote, () => {})
  }, [visible])

  const page = book?.current_page
  return (
    <section
      aria-label="Continue"
      className="mx-auto mt-4 grid min-h-20 w-full max-w-[720px] shrink-0 auto-cols-fr grid-flow-col content-start gap-3 px-4 pb-6 max-md:grid-flow-row"
    >
      {lastChat && (
        <Card
          label="Your last chat"
          text={lastChat.title}
          to={lastChat.document_id ? bookPath(lastChat.document_id, null, lastChat.id) : `/chat/${lastChat.id}`}
        />
      )}
      {book && (
        <Card label={page ? `Reading, page ${page} of ${book.page_count}` : 'Reading'} text={book.title} to={bookPath(book.id)} />
      )}
      {note && <Card label="Your last note" text={note.text} to={bookPath(note.document_id, note.page)} />}
    </section>
  )
}

const Card = ({ label, text, to }: { label: string; text: string; to: string }) => (
  <a href={to} onClick={follow} className="group-box min-w-0 px-4 py-3 transition-colors hover:bg-fill">
    <span className="mb-0.5 block truncate text-[13px] leading-5 text-muted tabular-nums">{label}</span>
    <span className="block truncate text-[15px] leading-5 font-medium">{text}</span>
  </a>
)
