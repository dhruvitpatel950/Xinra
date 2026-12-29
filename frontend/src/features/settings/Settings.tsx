import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react'
import Icon from '../../components/Icon'
import { api } from '../../lib/api'
import { logOut } from '../../lib/auth'
import { type CostReport, paidThisMonth } from '../../lib/costs'
import { follow } from '../../lib/navigation'
import { chooseTheme, chosenTheme, watchTheme } from '../../lib/theme'

type Provider = { model: string; provider: string; has_key: boolean }
type Report = { chat: Provider; embeddings: Provider }

const themes = [
  ['Auto', null],
  ['Light', 'light'],
  ['Dark', 'dark'],
] as const
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const row = 'flex min-h-13 w-full items-center gap-3 px-4 py-2 text-[15px]'

async function read(path: string) {
  const response = await api(path)
  if (!response.ok) throw new Error()
  return response.json()
}

async function leave() {
  try {
    await logOut()
  } catch {
    return alert('Xinra could not log you out. Try again.')
  }
  location.replace('/') // a new page, so nothing of this user stays in the tab
}

export default function Settings({ name }: { name: string }) {
  const theme = useSyncExternalStore(watchTheme, chosenTheme)
  const [settings, setSettings] = useState<Report | null>(null)
  const [paid, setPaid] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)

  function load() {
    setFailed(false)
    read('/api/v1/settings').then(setSettings, () => setFailed(true))
    read('/api/v1/costs').then(({ days }: CostReport) => setPaid(paidThisMonth(days)), () => {}) // the Usage page shows the error
  }
  useEffect(load, [])

  return (
    <main className="mx-auto max-w-[680px] px-4 py-6 md:px-8 md:py-10">
      <h1 className="title">Settings</h1>

      <div className="group-box mt-5 flex items-center gap-3.5 p-4">
        <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-lg font-semibold text-on-tint">
          {[...name][0].toUpperCase()}
        </span>
        <p className="min-w-0 truncate text-[17px] font-semibold">{name}</p>
      </div>

      <div className={`group-box mt-5 flex-wrap ${row}`}>
        <Tile icon="theme" color="bg-[#5d7a98]" />
        <span className="flex-1">Appearance</span>
        <div role="group" aria-label="Appearance" className="segmented">
          {themes.map(([label, value]) => (
            <button key={label} type="button" aria-pressed={theme === value} onClick={() => chooseTheme(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="group-box mt-5 divide-y divide-line overflow-hidden">
        <a href="/usage" onClick={follow} className={`${row} -outline-offset-2 transition-colors hover:bg-fill`}>
          <Tile icon="costs" color="bg-[#b56d00]" />
          <span className="flex-1">Usage</span>
          {paid !== null && <span className="text-sm text-muted tabular-nums">{dollars.format(paid)} this month</span>}
          <span className="text-muted">
            <Icon name="chevron" />
          </span>
        </a>
        {settings && (
          <>
            <More icon="model" color="bg-[#3d5f8a]" name="AI models">
              <dl className="space-y-2.5">
                <Model use="Chat and summaries" {...settings.chat} />
                <Model use="Search in your books" {...settings.embeddings} />
              </dl>
              <p className="mt-3 text-muted">To change a model, edit the file .env and start Xinra again.</p>
            </More>
            <More icon="lock" color="bg-[#4d7a6c]" name="What leaves this computer">
              <ul className="list-disc space-y-1.5 pl-4 marker:text-muted">
                <li>
                  {settings.chat.provider} gets your messages, your username, and the passages that Xinra finds for them.
                </li>
                <li>{settings.chat.provider} gets the full text of a book when you create its summary.</li>
                <li>
                  {settings.embeddings.provider} gets the text of each PDF that you upload, and each search in your books.
                </li>
              </ul>
              <p className="mt-3">Your PDF files, notes, saved chats, and password stay on this computer.</p>
            </More>
          </>
        )}
      </div>
      {failed && (
        <div role="alert" className="notice mt-4">
          <p>Xinra could not load the settings. Check that it is running.</p>
          <button type="button" onClick={load} className="button">
            Try again
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={leave}
        className="group-box mt-5 h-13 w-full cursor-pointer text-[15px] font-medium text-danger transition-colors hover:bg-fill"
      >
        Log out
      </button>
    </main>
  )
}

type TileProps = { icon: 'theme' | 'costs' | 'model' | 'lock'; color: string }

function Tile({ icon, color }: TileProps) {
  return (
    <span className={`flex size-7.5 shrink-0 items-center justify-center rounded-[9px] text-white ${color}`}>
      <Icon name={icon} />
    </span>
  )
}

function More({ name, children, ...tile }: TileProps & { name: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary
        className={`${row} cursor-pointer list-none -outline-offset-2 transition-colors hover:bg-fill [&::-webkit-details-marker]:hidden`}
      >
        <Tile {...tile} />
        <span className="flex-1">{name}</span>
        <span className="text-muted transition-transform group-open:rotate-90 motion-reduce:transition-none">
          <Icon name="chevron" />
        </span>
      </summary>
      <div className="pr-4 pb-4 pl-14.5 text-sm leading-5 text-soft">{children}</div>
    </details>
  )
}

function Model({ use, model, provider, has_key }: Provider & { use: string }) {
  return (
    <div>
      <dt className="font-medium text-ink">{use}</dt>
      <dd className="wrap-anywhere">
        {model} · {provider} · {has_key ? 'key is set' : 'no key'}
      </dd>
    </div>
  )
}
