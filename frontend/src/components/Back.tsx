import { follow } from '../lib/navigation'
import Icon from './Icon'

/** The link above a page title, to the page that this one belongs to. */
export default function Back({ to, children }: { to: string; children: string }) {
  return (
    <a href={to} onClick={follow} className="-ml-1 inline-flex items-center text-sm text-tint underline-offset-4 hover:underline max-md:min-h-9">
      <span className="rotate-180">
        <Icon name="chevron" />
      </span>
      {children}
    </a>
  )
}
