const MIN = 24 // letters. Shorter text can also be in another sentence of the page.
const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/**
 * Say for each piece of a page if it belongs to the passage.
 * The PDF and the passage have different spaces and hyphens, so only the letters count.
 */
export function inPassage(pieces: string[], passage: string): boolean[] {
  const found = letters(passage)
  const parts = pieces.map(letters)
  const page = parts.join('')
  let start = 0
  return parts.map((part) => {
    const end = start + part.length
    // Look at the text after the start of a short piece, and before its end.
    const match =
      part.length > 0 &&
      [page.slice(start, Math.max(end, start + MIN)), page.slice(Math.max(0, Math.min(start, end - MIN)), end)].some(
        (text) => text.length >= MIN && found.includes(text),
      )
    start = end
    return match
  })
}
