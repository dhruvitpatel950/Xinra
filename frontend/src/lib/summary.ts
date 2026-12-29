import { request } from './documents.ts'

export type BookSummary = {
  summary: string | null
  sections: { title: string; page_start: number; summary: string | null }[]
  running: boolean
  error: string | null
  provider: string
  estimated_usd: number | null
}

export const readSummary = async (bookId: number): Promise<BookSummary> =>
  (await request(`/${bookId}/summary`)).json()
/** Create the missing summaries. With `again`, replace all of them. */
export const createSummary = (bookId: number, again = false) =>
  request(`/${bookId}/summary?again=${again}`, { method: 'POST' })
