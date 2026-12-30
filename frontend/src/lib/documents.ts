import { api } from './api.ts'

export const statusNames = { wishlist: 'Wishlist', ongoing: 'Ongoing', read: 'Read' }
export type ReadingStatus = keyof typeof statusNames

/** A book. Without a PDF, its status is "no_file". */
export type Document = {
  id: number
  title: string
  author: string
  reading_status: ReadingStatus
  file_size: number | null
  created_at: string
  status: 'no_file' | 'uploaded' | 'processing' | 'ready' | 'failed'
  error_message: string | null
  page_count: number | null
  current_page: number | null // where the user stopped reading
  read_at: string | null
  structure_source: 'outline' | 'headings' | null
  sections: { title: string; page_start: number; page_end: number }[]
}

const MAX_BYTES = 100 * 1024 * 1024
const NOT_AVAILABLE = 'Xinra is not available. Check that it is running.'

export async function request(path = '', options?: RequestInit): Promise<Response> {
  const response = await api(`/api/v1/documents${path}`, options).catch(() => null)
  if (!response) throw new Error(NOT_AVAILABLE)
  if (response.ok) return response
  const { detail } = await response.json().catch(() => ({}))
  throw new Error(typeof detail === 'string' ? detail : NOT_AVAILABLE)
}

export const listDocuments = async (): Promise<Document[]> => (await request()).json()

function sendFile(path: string, method: string, file: File): Promise<Response> {
  // Check here too: a server that refuses a large file can look like a lost connection.
  if (file.size > MAX_BYTES) return Promise.reject(new Error('This file is larger than 100 MB.'))
  const body = new FormData()
  body.append('file', file)
  return request(path, { method, body })
}

export function sendJson(path: string, method: string, body: object): Promise<Response> {
  return request(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
}

/** Return false if the same file is already in the library. */
export const uploadDocument = async (file: File): Promise<boolean> =>
  (await sendFile('', 'POST', file)).status === 201

/** Add the PDF of a book that has none. */
export async function addFile(id: number, file: File): Promise<void> {
  const book: Document = await (await sendFile(`/${id}/file`, 'PUT', file)).json()
  if (book.id !== id) throw new Error(`This PDF is already in your library as "${book.title}".`)
}

export const addWishlistBook = (title: string, author: string) =>
  sendJson('/wishlist', 'POST', { title, author })

export const changeBook = (
  id: number,
  change: Partial<Pick<Document, 'title' | 'author' | 'reading_status' | 'current_page'>>,
) => sendJson(`/${id}`, 'PATCH', change)

/** The text behind a source of an answer. */
export const readPassage = async (id: number, chunkId: number): Promise<string> =>
  (await (await request(`/${id}/passages/${chunkId}`)).json()).text

export const fileUrl = (id: number) => `/api/v1/documents/${id}/file`

/** The first page of the PDF, as an image. */
export const coverUrl = (id: number) => `/api/v1/documents/${id}/cover`

export const deleteDocument = (id: number) => request(`/${id}`, { method: 'DELETE' })

export const retryDocument = (id: number) => request(`/${id}/retry`, { method: 'POST' })

export const isWaiting = ({ status }: Document) => status === 'uploaded' || status === 'processing'

export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`

/** The book to continue: the last one that the user read. */
export function lastRead(books: Document[]): Document | undefined {
  const started = books.filter(
    (book) => book.status === 'ready' && book.reading_status !== 'read' && (book.reading_status === 'ongoing' || book.read_at),
  )
  const last = (book: Document) => book.read_at ?? book.created_at
  return started.reduce<Document | undefined>(
    (best, book) => (best && last(best) >= last(book) ? best : book),
    undefined,
  )
}
