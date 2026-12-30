import type { MouseEvent } from 'react'

/** Open a screen of the web app. App listens for this event, also when the address stays the same. */
export function go(path: string) {
  if (location.pathname + location.search !== path) history.pushState(null, '', path)
  dispatchEvent(new PopStateEvent('popstate'))
}

/** Use as onClick of a link to a screen, so the page does not load again. */
export function follow(event: MouseEvent<HTMLAnchorElement>) {
  if (event.ctrlKey || event.metaKey || event.shiftKey) return // open in a new tab or window
  event.preventDefault()
  go(event.currentTarget.getAttribute('href')!)
}

/** A chunk is the passage to mark on the page. */
export function bookPath(id: number, page?: number | null, chat?: number | null, chunk?: number | null): string {
  const query = [page && `page=${page}`, chunk && `chunk=${chunk}`, chat && `chat=${chat}`].filter(Boolean).join('&')
  return `/library/${id}${query && `?${query}`}`
}

/** Read an address from bookPath. Return null for another screen. */
export function readBookPath({ pathname, search }: { pathname: string; search: string }) {
  const id = Number(pathname.match(/^\/library\/(\d+)\/?$/)?.[1])
  if (!id) return null
  const query = new URLSearchParams(search)
  const number = (name: string) => (/^\d+$/.test(query.get(name) ?? '') && Number(query.get(name))) || null
  return { id, page: number('page'), chat: number('chat'), chunk: number('chunk') }
}
