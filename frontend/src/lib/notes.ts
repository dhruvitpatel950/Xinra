import { api } from './api.ts'
import { request, sendJson } from './documents.ts'

export type Note = { id: number; text: string; page: number | null }
export type NewNote = Omit<Note, 'id'>

export const listNotes = async (bookId: number): Promise<Note[]> => (await request(`/${bookId}/notes`)).json()
export const addNote = (bookId: number, note: NewNote) => sendJson(`/${bookId}/notes`, 'POST', note)
export const changeNote = (bookId: number, id: number, note: NewNote) =>
  sendJson(`/${bookId}/notes/${id}`, 'PUT', note)
export const deleteNote = (bookId: number, id: number) =>
  request(`/${bookId}/notes/${id}`, { method: 'DELETE' })

/** The newest note of all books, or null. */
export const latestNote = async (): Promise<(Note & { document_id: number; document: string }) | null> =>
  (await api('/api/v1/notes/latest')).json()
