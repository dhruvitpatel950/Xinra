import { useEffect, useState } from 'react'
import { type Document, isWaiting, listDocuments } from '../../lib/documents'

/** The books of the user. The list is loaded again until all PDFs are read. */
export function useDocuments() {
  const [documents, setDocuments] = useState<Document[] | null>(null)
  const [error, setError] = useState('')

  /** Do something, then load the list again. Return false after an error. */
  async function run(action?: () => Promise<unknown>): Promise<boolean> {
    setError('')
    let done = true
    try {
      await action?.()
    } catch (e) {
      done = false
      setError((e as Error).message)
    }
    try {
      setDocuments(await listDocuments())
    } catch (e) {
      setError((e as Error).message)
    }
    return done
  }
  useEffect(() => void run(), [])

  // Each answer is a new list, so this starts the next wait.
  useEffect(() => {
    if (!documents?.some(isWaiting)) return
    const timer = setTimeout(async () => {
      const latest = await listDocuments().catch(() => null)
      setDocuments((shown) => latest ?? (shown && [...shown]))
    }, 2000)
    return () => clearTimeout(timer)
  }, [documents])

  return { documents, error, run }
}
