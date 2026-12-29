import { useEffect, useState } from 'react'
import { api } from '../../lib/api'

type Provider = { model: string; provider: string; has_key: boolean }
type Report = { chat: Provider; embeddings: Provider }

export default function Settings() {
  const [settings, setSettings] = useState<Report | null>(null)
  const [failed, setFailed] = useState(false)

  function load() {
    setFailed(false)
    api('/api/v1/settings')
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then(setSettings, () => setFailed(true))
  }
  useEffect(load, [])

  return (
    <main className="mx-auto max-w-[800px] px-4 py-6 md:px-8 md:py-10">
      <h1 className="title">Settings</h1>
      <p className="mt-1.5 text-sm leading-5 text-soft">You can only read them here. To change one, edit the file .env and start Xinra again.</p>
      {failed ? (
        <div role="alert" className="notice mt-6">
          <p>Xinra could not load the settings. Check that it is running.</p>
          <button type="button" onClick={load} className="button">
            Try again
          </button>
        </div>
      ) : !settings ? (
        <p role="status" className="mt-6 text-sm text-soft">
          Loading
        </p>
      ) : (
        <>
          <h2 className="mt-8 text-[15px] font-semibold">AI models</h2>
          <dl className="group-box mt-3 divide-y divide-line text-sm leading-5">
            <Model use="Chat and summaries" {...settings.chat} />
            <Model use="Search in your books" {...settings.embeddings} />
          </dl>
          <h2 className="mt-8 text-[15px] font-semibold">What leaves this computer</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-5 text-soft marker:text-muted">
            <li>
              {settings.chat.provider} gets your messages, your username, and the passages that Xinra finds for them.
            </li>
            <li>{settings.chat.provider} gets the full text of a book when you create its summary.</li>
            <li>
              {settings.embeddings.provider} gets the text of each PDF that you upload, and each search in your books.
            </li>
          </ul>
          <p className="mt-3 text-sm leading-5 text-soft">
            Your PDF files, notes, saved chats, and password stay on this computer.
          </p>
        </>
      )}
    </main>
  )
}

function Model({ use, model, provider, has_key }: Provider & { use: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3">
      <dt className="font-medium">{use}</dt>
      <dd className="wrap-anywhere text-soft">
        {model} · {provider} · {has_key ? 'key is set' : 'no key'}
      </dd>
    </div>
  )
}
