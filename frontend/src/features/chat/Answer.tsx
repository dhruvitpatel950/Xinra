import { isValidElement, memo, type PointerEvent, type ReactNode, type SyntheticEvent, useEffect, useRef, useState } from 'react'
import Markdown, { type Components } from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import CopyButton from '../../components/CopyButton'
import { groupSources, pages, type Source } from '../../lib/chat'
import { bookPath, follow } from '../../lib/navigation'
import Passage, { type Cited } from './Passage'

// A model can write this address too, but it only opens a page of a book.
const CITATION = /^\/library\/\d+\?page=\d+(&chunk=\d+)?#source$/
const sourcePath = ({ document_id, page_start, chunk_id }: Source) => bookPath(document_id, page_start, null, chunk_id)
const plugins = [remarkGfm]
const htmlPlugins = [rehypeHighlight]

function Code({ children }: { children?: ReactNode }) {
  const code = useRef<HTMLPreElement>(null)
  const { className = '' } = isValidElement<{ className?: string }>(children) ? children.props : {}
  return (
    <div className="code">
      <div className="flex items-center justify-between border-b border-line py-0.5 pr-1 pl-3.5 text-xs text-muted">
        {className.match(/language-(\S+)/)?.[1] ?? 'text'}
        <CopyButton name="Copy code" text={() => code.current!.textContent!.trimEnd()} />
      </div>
      <pre ref={code}>{children}</pre>
    </div>
  )
}

// Answers are untrusted. react-markdown does not render raw HTML, and these rules cover the rest.
const components: Components = {
  pre: ({ children }) => <Code>{children}</Code>,
  // A remote image can send private text to another website, so show only its address.
  img: ({ src, alt }) => (
    <span>
      [Image not loaded: {alt} {String(src ?? '')}]
    </span>
  ),
  // Show the full address, so a link cannot hide where it goes.
  a: ({ href, children }) =>
    href && CITATION.test(href) ? (
      <a href={href.replace('#source', '')} onClick={follow} className="citation">
        <span className="sr-only">Source </span>
        {children}
      </a>
    ) : (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
        {href && children !== href && ` (${href})`}
      </a>
    ),
}

type Props = { content: string; sources?: Source[]; oneBook: boolean }

export default memo(function Answer({ content, sources = [], oneBook }: Props) {
  const [cited, setCited] = useState<Cited | null>(null)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])

  /** Wait a moment, so the pointer can cross a citation, or move from it to the passage. */
  function show(next: Cited | null, delay = 200) {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCited(next), delay)
  }
  function citation({ target }: SyntheticEvent): Cited | null {
    const link = (target as Element).closest('a.citation')
    const source = sources[Number(link?.textContent?.match(/\d+$/)?.[0]) - 1]
    return link && source?.chunk_id ? { link, source, chunkId: source.chunk_id } : null
  }
  function tap(event: SyntheticEvent) {
    // A finger cannot hover, so the first tap shows the passage, which has a link to the page.
    const found = citation(event)
    if (!found || (event.nativeEvent as globalThis.PointerEvent).pointerType !== 'touch') return
    event.preventDefault()
    event.stopPropagation()
    show(found, 0)
  }
  const hover = (event: PointerEvent) => {
    const found = event.pointerType === 'mouse' && citation(event)
    if (found) show(found)
  }

  // Only [S1] to the last source. A book can contain the same characters.
  const text = content.replace(/\[S(\d+)\]/g, (all, n) => 
    sources[n - 1] ? `[${n}](${sourcePath(sources[n - 1])}#source)` : all,
  )
  return (
    <>
      <div
        className="answer"
        onPointerOver={hover}
        onPointerOut={(event) => event.pointerType === 'mouse' && citation(event) && show(null)}
        onFocus={(event) => event.target.matches(':focus-visible') && show(citation(event))}
        onBlur={() => show(null)}
        onClickCapture={tap}
      >
        <Markdown remarkPlugins={plugins} rehypePlugins={htmlPlugins} components={components}>
          {text}
        </Markdown>
      </div>
      {cited && (
        <Passage
          {...cited}
          path={sourcePath(cited.source)}
          onEnter={() => clearTimeout(timer.current)}
          onLeave={() => show(null)}
          onClose={() => setCited(null)}
        />
      )}
      {sources.length > 0 && (
        <>
          <h3 className="mt-5 text-[13px] leading-5 font-medium text-soft">Sources</h3>
          {groupSources(sources).map(({ document, chapters }) => (
            <div key={chapters[0].items[0].number} className="mt-2 flex w-fit max-w-full gap-3 rounded-2xl bg-fill py-2.5 pr-4 pl-3">
              <img src="/owl-bronze.svg" alt="" className="size-7 shrink-0" />
              <div className="min-w-0">
                {!oneBook && <p className="text-sm leading-5 font-semibold wrap-anywhere">{document}</p>}
                {chapters.map(({ title, items }) => (
                  <div key={items[0].number} className="mt-1 text-[13px] leading-5 wrap-anywhere text-soft">
                    {title && <p className="text-muted">{title}</p>}
                    <ul className="flex flex-wrap gap-x-3.5 gap-y-1 tabular-nums">
                      {items.map(({ number, source }) => (
                        <li key={number}>
                          <a href={sourcePath(source)} onClick={follow} className="underline-offset-4 hover:underline">
                            {number}. {pages(source)}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </>
  )
})
