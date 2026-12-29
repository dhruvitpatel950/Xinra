import { memo } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Source } from '../../lib/chat'
import { bookPath, follow } from '../../lib/navigation'

// A model can write this address too, but it only opens a page of a book.
const CITATION = /^\/library\/\d+\?page=\d+#source$/
const sourcePath = ({ document_id, page_start }: Source) => bookPath(document_id, page_start)
const plugins = [remarkGfm]

// Answers are untrusted. react-markdown does not render raw HTML, and these rules cover the rest.
const components: Components = {
  // A remote image can send private text to another website, so show only its address.
  img: ({ src, alt }) => (
    <span>
      [Image not loaded: {alt} {String(src ?? '')}]
    </span>
  ),
  // Show the full address, so a link cannot hide where it goes.
  a: ({ href, children }) =>
    href && CITATION.test(href) ? (
      <a href={href.replace('#source', '')} onClick={follow} title="Open this page" className="citation">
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
  // Only [S1] to the last source. A book can contain the same characters.
  const text = content.replace(/\[S(\d+)\]/g, (all, n) => 
    sources[n - 1] ? `[${n}](${sourcePath(sources[n - 1])}#source)` : all,
  )
  return (
    <>
      <div className="answer">
        <Markdown remarkPlugins={plugins} components={components}>
          {text}
        </Markdown>
      </div>
      {sources.length > 0 && (
        <>
          <h3 className="mt-5 text-[13px] leading-5 font-medium text-soft">Sources</h3>
          <ol className="sources">
            {sources.map((source, index) => (
              <li key={index}>
                <a href={sourcePath(source)} onClick={follow} className="underline-offset-4 hover:underline">
                  {!oneBook && `${source.document}, `}
                  {source.page_start === source.page_end
                    ? `page ${source.page_start}`
                    : `pages ${source.page_start}–${source.page_end}`}
                </a>
                {source.section && <span className="text-muted"> · {source.section}</span>}
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  )
})
