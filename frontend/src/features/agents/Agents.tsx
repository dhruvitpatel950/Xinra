import { follow } from '../../lib/navigation'

const agents = [
  {
    name: 'Books',
    owl: '/owl-bronze.svg',
    path: '/library',
    text: 'Reads and searches your PDFs, and shows the page behind each answer. Its space has your shelf, a reader, notes, and summaries.',
  },
]

// From the roadmap in docs/XINRA_MASTER_BLUEPRINT.md.
const planned = [
  { name: 'Researcher', text: 'Searches the web, compares sources, and writes reports with links.' },
  { name: 'Lifestyle', text: 'Helps with your routines and shows your progress.' },
  { name: 'Finance', text: 'Explains your spending and investments. It can only read.' },
  { name: 'Reflection', text: 'A private space for a journal and for thinking.' },
]

/** Every agent, and the way into its space. */
export default function Agents() {
  return (
    <main className="mx-auto max-w-[880px] px-4 py-6 md:px-8 md:py-10">
      <h1 className="title">Agents</h1>
      <p className="mt-2.5 max-w-prose text-base leading-6 text-soft">
        Ask Xinra in the chat, and it uses the right agent. Or open an agent to work in its own space.
      </p>

      <ul className="mt-8 grid grid-cols-2 gap-3 max-md:grid-cols-1">
        {agents.map(({ name, owl, path, text }) => (
          <li key={name}>
            <a href={path} onClick={follow} className="group-box flex h-full gap-4 p-5 transition-colors hover:bg-fill">
              <img src={owl} alt="" className="size-12 shrink-0" />
              <span>
                <span className="block text-[17px] leading-6 font-semibold">{name}</span>
                <span className="mt-1 block text-sm leading-5 text-soft">{text}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>

      <h2 className="mt-10 px-1 text-[13px] font-semibold text-muted">Planned, not built yet</h2>
      <ul className="mt-2 divide-y divide-line rounded-[18px] border border-line">
        {planned.map(({ name, text }) => (
          <li key={name} className="flex gap-x-4 px-5 py-3.5 text-sm leading-5 max-md:flex-col">
            <span className="w-28 shrink-0 font-medium">{name}</span>
            <span className="text-soft">{text}</span>
          </li>
        ))}
      </ul>
    </main>
  )
}
