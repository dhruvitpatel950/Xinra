import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { pages, type Source } from '../../lib/chat'
import { readPassage } from '../../lib/documents'
import { follow } from '../../lib/navigation'
import { place } from '../../lib/place'

export type Cited = { link: Element; source: Source; chunkId: number }

type Props = Cited & { path: string; onEnter: () => void; onLeave: () => void; onClose: () => void }

/** The text behind a citation, next to it. */
export default function Passage({ link, source, chunkId, path, onEnter, onLeave, onClose }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('Loading')

  useEffect(() => {
    let current = true
    setText('Loading')
    readPassage(source.document_id, chunkId)
      .catch((error: Error) => error.message)
      .then((text) => current && setText(text))
    return () => {
      current = false
    }
  }, [chunkId])

  useLayoutEffect(() => {
    box.current!.showPopover()
    place(box.current!, link.getBoundingClientRect())
  }, [link, text])

  // The citation moves away when the page scrolls.
  useEffect(() => {
    const scrolled = ({ target }: Event) => box.current?.contains(target as Node) || onClose()
    addEventListener('scroll', scrolled, true)
    return () => removeEventListener('scroll', scrolled, true)
  }, [])

  return (
    <div
      ref={box}
      popover="auto"
      role="dialog"
      aria-label="Passage from the book"
      onToggle={(event) => event.newState === 'closed' && onClose()}
      onPointerEnter={onEnter}
      onPointerLeave={(event) => event.pointerType === 'mouse' && onLeave()}
      className="inset-auto m-0 w-96 max-w-[calc(100vw-16px)] rounded-[18px] border border-line bg-raised p-4 text-ink shadow-field"
    >
      <p className="text-[13px] leading-5 font-medium wrap-anywhere">{source.document}</p>
      {source.section && <p className="text-xs leading-5 wrap-anywhere text-muted">{source.section}</p>}
      <p tabIndex={0} className="mt-2 max-h-48 overflow-y-auto text-[13px] leading-5 wrap-anywhere whitespace-pre-line text-soft">
        {text}
      </p>
      <a href={path} onClick={follow} className="mt-3 inline-block text-[13px] font-medium text-tint underline-offset-4 hover:underline">
        Open {pages(source)}
      </a>
    </div>
  )
}
