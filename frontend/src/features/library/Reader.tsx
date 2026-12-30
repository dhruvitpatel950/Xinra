import { type FormEvent, useEffect, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist' // before the viewer, which needs it
import { EventBus, LinkTarget, PDFFindController, PDFLinkService, PDFViewer } from 'pdfjs-dist/web/pdf_viewer.mjs'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import Icon from '../../components/Icon'
import { changeBook, type Document, fileUrl, readPassage } from '../../lib/documents'
import { bookPath, follow } from '../../lib/navigation'
import { inPassage } from '../../lib/passage'
import { place } from '../../lib/place'
import './reader.css'

pdfjs.GlobalWorkerOptions.workerSrc = worker
// Fonts and decoders that only some PDFs need. See vite.config.js.
const extras = import.meta.env.DEV ? '/node_modules/pdfjs-dist' : '/pdfjs'
const SAVE_AFTER = 1000 // milliseconds on a page
const MAX_QUOTE = 2000

export type Quote = { text: string; page: number; to: 'chat' | 'notes' }

type Props = {
  book: Document
  /** Open this page. A new visit opens it again. */
  page: number
  visit: number
  /** Mark this passage, the source of an answer. */
  chunk: number | null
  onPage: (page: number) => void
  onQuote: (quote: Quote) => void
}

export default function Reader({ book, page: target, visit, chunk, onPage, onQuote }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const viewer = useRef<PDFViewer>(null)
  const bus = useRef<EventBus>(null)
  const pdf = useRef<Promise<pdfjs.PDFDocumentProxy>>(null)
  // The page to open, until the PDF is ready and visible.
  const waiting = useRef<number | null>(target)
  // The page that a link opened. It is not the place where the user reads, until they turn the page.
  const opened = useRef<number | null>(target)
  const passage = useRef('')
  const showPassage = useRef(false)
  const searching = useRef(false)
  const [page, setPage] = useState(target)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [search, setSearch] = useState(false)
  const [quote, setQuote] = useState<{ text: string; page: number; rect: DOMRect } | null>(null)

  /** Set the size, and open the page that waits. A hidden reader has no size, so this runs again when it appears. */
  function layout() {
    const view = viewer.current
    if (!view?.pagesCount || !container.current?.clientWidth) return
    // "auto" follows the width of the reader. After a click on Larger, this is a number, which stays.
    view.currentScaleValue = view.currentScaleValue || 'auto'
    if (waiting.current) {
      view.scrollPageIntoView({ pageNumber: Math.min(waiting.current, view.pagesCount) })
      setPage(view.currentPageNumber)
      waiting.current = null
    }
  }

  /** Mark a passage. It can start on a page after the first one of its source. */
  async function findPassage(chunk: number, isCurrent: () => boolean) {
    const [text, file] = await Promise.all([readPassage(book.id, chunk), pdf.current!])
    for (let number = target; number <= Math.min(target + 3, file.numPages); number++) {
      const { items } = await (await file.getPage(number)).getTextContent()
      if (!isCurrent()) return
      if (!inPassage(items.map((item) => ('str' in item ? item.str : '')), text).includes(true)) continue
      if (number !== target) {
        opened.current = waiting.current = number
        layout()
      }
      passage.current = text
      container.current!.querySelectorAll('.page').forEach(mark)
      return
    }
  }

  /** Mark the lines of the passage on a page. The first mark must be visible. */
  function mark(pageElement: Element) {
    const lines = [...pageElement.querySelectorAll<HTMLElement>('.textLayer span:not(.markedContent)')]
    const cited = inPassage(lines.map((line) => line.textContent), passage.current)
    lines.forEach((line, index) => line.classList.toggle('cited', cited[index]))
    const first = lines[cited.indexOf(true)]
    if (!first || !showPassage.current) return
    showPassage.current = false
    const box = container.current!
    // Not scrollIntoView, which also moves the page around the reader.
    box.scrollTop += first.getBoundingClientRect().top - box.getBoundingClientRect().top - 96
  }

  useEffect(() => {
    const closed = new AbortController()
    const eventBus = (bus.current = new EventBus())
    const linkService = new PDFLinkService({ eventBus, externalLinkTarget: LinkTarget.BLANK })
    const view = (viewer.current = new PDFViewer({
      container: container.current!,
      eventBus,
      linkService,
      findController: new PDFFindController({ eventBus, linkService }),
      annotationEditorMode: pdfjs.AnnotationEditorType.DISABLE,
      annotationMode: pdfjs.AnnotationMode.ENABLE,
      removePageBorders: true,
      ...({ abortSignal: closed.signal } as object), // the types of pdf.js do not have it
    }))
    linkService.setViewer(view)
    waiting.current ??= opened.current ?? 1

    let unsaved: number | null = null
    let timer = 0
    function save() {
      clearTimeout(timer)
      if (unsaved) changeBook(book.id, { current_page: unsaved }).catch(() => {}) // the next page tries again
      unsaved = null
    }
    eventBus.on('pagesinit', () => {
      setState('ready')
      layout()
    })
    // Now the real size of each page is known, so the place can be wrong.
    eventBus.on('pagesloaded', () => {
      if (view.hasEqualPageSizes || !opened.current || showPassage.current) return
      waiting.current = opened.current
      layout()
    })
    eventBus.on('pagechanging', ({ pageNumber }: { pageNumber: number }) => {
      if (waiting.current || !container.current?.clientWidth) return
      setPage(pageNumber)
      if (pageNumber === opened.current || searching.current) return
      opened.current = null
      onPage(pageNumber)
      unsaved = pageNumber
      clearTimeout(timer)
      timer = setTimeout(save, SAVE_AFTER)
    })
    eventBus.on('textlayerrendered', ({ source }: { source: { div: HTMLElement } }) => {
      if (passage.current) mark(source.div)
    })

    const task = pdfjs.getDocument({
      url: fileUrl(book.id),
      cMapUrl: `${extras}/cmaps/`,
      standardFontDataUrl: `${extras}/standard_fonts/`,
      wasmUrl: `${extras}/wasm/`,
      iccUrl: `${extras}/iccs/`,
    })
    pdf.current = task.promise
    setState('loading')
    task.promise.then(
      (pdf) => {
        if (closed.signal.aborted) return
        linkService.setDocument(pdf)
        view.setDocument(pdf)
      },
      () => closed.signal.aborted || setState('failed'),
    )
    const size = new ResizeObserver(layout)
    size.observe(container.current!)
    return () => {
      save()
      closed.abort()
      size.disconnect()
      view.setDocument(null as never)
      task.destroy()
      viewer.current = null
    }
  }, [attempt])

  // Open the page of a link, and mark its passage.
  useEffect(() => {
    let current = true
    passage.current = ''
    container.current!.querySelectorAll('.cited').forEach((line) => line.classList.remove('cited'))
    opened.current = waiting.current = target
    showPassage.current = !!chunk
    layout()
    if (chunk) {
      findPassage(chunk, () => current).catch(() => {}) // the page is open, only the mark is missing
    }
    return () => {
      current = false
    }
  }, [visit])

  // Offer to use the selected text. Wait until the selection is finished.
  useEffect(() => {
    let timer = 0
    function read() {
      const selection = getSelection()
      const range = selection?.rangeCount ? selection.getRangeAt(0) : null
      const text = selection?.toString().replace(/\s+/g, ' ').trim().slice(0, MAX_QUOTE)
      const start = range?.startContainer.parentElement?.closest<HTMLElement>('.page')
      if (!text || !start || !container.current?.contains(start)) return setQuote(null)
      setQuote({ text, page: Number(start.dataset.pageNumber), rect: range!.getBoundingClientRect() })
    }
    const changed = () => {
      clearTimeout(timer)
      timer = setTimeout(read, 250)
    }
    document.addEventListener('selectionchange', changed)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('selectionchange', changed)
    }
  }, [])

  // The browser finds only the pages that are drawn, so Xinra searches the book. A second time, the browser does it.
  useEffect(() => {
    function open(event: KeyboardEvent) {
      if (event.key !== 'f' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
      if (searching.current || !container.current?.clientWidth) return
      event.preventDefault()
      changeSearch(true)
    }
    addEventListener('keydown', open)
    return () => removeEventListener('keydown', open)
  }, [])

  function changeSearch(open: boolean) {
    searching.current = open
    setSearch(open)
    if (!open) {
      bus.current?.dispatch('findbarclose', {})
      container.current?.focus()
    }
  }

  function use(to: Quote['to']) {
    onQuote({ text: quote!.text, page: quote!.page, to })
    getSelection()?.removeAllRanges()
    setQuote(null)
  }

  return (
    <div className="relative flex min-w-0 flex-1 flex-col bg-window">
      <div className="flex h-12 shrink-0 items-center gap-0.5 border-b border-line bg-sheet px-2 max-md:gap-0">
        <Chapters book={book} page={page} />
        <PageNumber key={page} page={page} count={book.page_count!} onOpen={(number) => viewer.current && (viewer.current.currentPageNumber = number)} />
        <span className="flex-1" />
        <button type="button" onClick={() => viewer.current?.decreaseScale()} aria-label="Smaller" title="Smaller" className="icon-button">
          <Icon name="minus" />
        </button>
        <button type="button" onClick={() => viewer.current?.increaseScale()} aria-label="Larger" title="Larger" className="icon-button">
          <Icon name="plus" />
        </button>
        <button
          type="button"
          onClick={() => changeSearch(!search)}
          aria-expanded={search}
          aria-label="Search in this book"
          title="Search in this book"
          className="icon-button"
        >
          <Icon name="search" />
        </button>
        <a
          href={fileUrl(book.id)}
          target="_blank"
          aria-label="Open the PDF in a new tab, to print or save it"
          title="Open the PDF in a new tab, to print or save it"
          className="icon-button"
        >
          <Icon name="open" />
        </a>
      </div>
      {search && <Search bus={bus.current!} onClose={() => changeSearch(false)} />}
      <div className="relative min-h-0 flex-1">
        <div
          ref={container}
          tabIndex={0}
          role="region"
          aria-label={`Pages of ${book.title}`}
          onScroll={() => quote && setQuote(null)}
          className="absolute inset-0 overflow-auto pt-3 -outline-offset-2"
        >
          <div className="pdfViewer" />
        </div>
        {state !== 'ready' && (
          <div className="absolute inset-0 flex items-center justify-center bg-window p-4 text-sm text-soft">
            {state === 'loading' ? (
              <p role="status">Opening the book</p>
            ) : (
              <div role="alert" className="notice">
                <p>Xinra could not open this PDF.</p>
                <button type="button" onClick={() => setAttempt(attempt + 1)} className="button">
                  Try again
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      {quote && (
        <div
          key={quote.text}
          ref={(box) => {
            if (!box) return
            box.showPopover()
            place(box, quote.rect)
          }}
          popover="manual"
          role="toolbar"
          aria-label="Selected text"
          // Keep the selection when a button gets the click.
          onPointerDown={(event) => event.preventDefault()}
          className="inset-auto m-0 flex gap-0.5 rounded-xl border border-line bg-raised p-1 text-ink shadow-field"
        >
          <button type="button" onClick={() => use('chat')} className="h-9 cursor-pointer rounded-lg px-3 text-sm font-medium hover:bg-fill max-md:h-11">
            Ask
          </button>
          <button type="button" onClick={() => use('notes')} className="h-9 cursor-pointer rounded-lg px-3 text-sm font-medium hover:bg-fill max-md:h-11">
            Add note
          </button>
        </div>
      )}
    </div>
  )
}

function PageNumber({ page, count, onOpen }: { page: number; count: number; onOpen: (page: number) => void }) {
  function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onOpen(Number(new FormData(event.currentTarget).get('page')))
  }
  return (
    <form onSubmit={open} className="flex items-center gap-1.5 text-[13px] text-soft tabular-nums">
      <input
        name="page"
        type="number"
        defaultValue={page}
        min={1}
        max={count}
        required
        aria-label="Page"
        className="h-8 w-14 rounded-lg bg-fill text-center text-ink [appearance:textfield] max-md:h-10 max-md:text-base"
      />
      of {count}
    </form>
  )
}

function Chapters({ book, page }: { book: Document; page: number }) {
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  if (!book.sections.length) return null
  const current = book.sections.findLastIndex(({ page_start }) => page_start <= page)
  return (
    <>
      <button ref={button} type="button" popoverTarget="chapters" aria-label="Chapters" title="Chapters" className="icon-button">
        <Icon name="list" />
      </button>
      <div
        ref={list}
        id="chapters"
        popover="auto"
        onToggle={({ newState }) => {
          if (newState !== 'open') return
          place(list.current!, button.current!.getBoundingClientRect())
          const row = list.current!.querySelector<HTMLElement>('[aria-current]')
          if (row) list.current!.scrollTop = row.offsetTop - 80
        }}
        className="inset-auto m-0 max-h-[60vh] w-80 max-w-[calc(100vw-16px)] overflow-y-auto rounded-[18px] border border-line bg-raised p-2 text-ink shadow-field"
      >
        <p className="px-2.5 py-1 text-[13px] text-muted">
          {book.sections.length === 1 ? '1 chapter' : `${book.sections.length} chapters`}
          {book.structure_source === 'headings' && ', found by text size'}
        </p>
        <ol>
          {book.sections.map(({ title, page_start }, index) => (
            <li key={index}>
              <a
                href={bookPath(book.id, page_start)}
                onClick={(event) => {
                  list.current!.hidePopover()
                  follow(event)
                }}
                aria-current={index === current || undefined}
                className="flex justify-between gap-4 rounded-lg px-2.5 py-1.5 text-sm leading-5 text-soft hover:bg-fill hover:text-ink aria-[current]:bg-fill-strong aria-[current]:font-semibold aria-[current]:text-ink"
              >
                <span className="min-w-0 wrap-anywhere">{title}</span>
                <span className="shrink-0 font-normal text-muted tabular-nums">{page_start}</span>
              </a>
            </li>
          ))}
        </ol>
      </div>
    </>
  )
}

function Search({ bus, onClose }: { bus: EventBus; onClose: () => void }) {
  const [result, setResult] = useState('')

  useEffect(() => {
    const show = ({ matchesCount: { current, total } }: { matchesCount: { current: number; total: number } }) =>
      setResult(total ? `${current} of ${total}` : 'Not found')
    bus.on('updatefindcontrolstate', show)
    bus.on('updatefindmatchescount', show)
    return () => {
      bus.off('updatefindcontrolstate', show)
      bus.off('updatefindmatchescount', show)
    }
  }, [bus])

  function find(query: string, again: boolean, findPrevious = false) {
    if (!query) return setResult('')
    bus.dispatch('find', { type: again ? 'again' : '', query, findPrevious, highlightAll: true, caseSensitive: false, entireWord: false, matchDiacritics: false })
  }
  return (
    <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-sheet px-3">
      <input
        type="search"
        autoFocus
        aria-label="Words in this book"
        placeholder="Search in this book"
        maxLength={200}
        onChange={({ target }) => find(target.value, false)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose()
          if (event.key === 'Enter') find(event.currentTarget.value, true, event.shiftKey)
        }}
        className="h-8 min-w-0 flex-1 rounded-lg bg-fill px-3 text-sm -outline-offset-2 placeholder:text-muted max-md:h-10 max-md:text-base"
      />
      <p role="status" className="shrink-0 text-[13px] text-muted tabular-nums">
        {result}
      </p>
      <button type="button" onClick={onClose} className="button h-8 px-3">
        Done
      </button>
    </div>
  )
}
