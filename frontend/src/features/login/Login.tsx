import { type FormEvent, useState } from 'react'
import { logIn, type User } from '../../lib/auth'

const field =
  'mt-1.5 block h-11 w-full rounded-xl border border-line bg-raised px-3 text-base'

export default function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [isNew, setIsNew] = useState(false)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setError('')
    setSending(true)
    try {
      onLogin(await logIn(isNew ? 'register' : 'login', fields))
    } catch (e) {
      setError((e as Error).message)
      setSending(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-window p-4 text-ink">
      <title>{isNew ? 'Create an account | Xinra' : 'Log in | Xinra'}</title>
      <div className="w-full max-w-[380px]">
        <img src="/owl.svg" alt="" className="mx-auto -mb-6 size-28" />
        <div className="relative rounded-[22px] border border-line bg-sheet p-8 shadow-field max-md:p-6">
          <h1 className="title text-[28px]">{isNew ? 'Create an account' : 'Log in to Xinra'}</h1>
          <p className="mt-2 text-sm leading-6 text-soft">
            {isNew ? 'Xinra becomes your personal assistant.' : 'Your personal assistant.'}
          </p>

          <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
            <label className="text-[13px] font-medium">
              {isNew ? 'Username' : 'Username or email'}
              <input
                name={isNew ? 'username' : 'login'}
                autoComplete="username"
                required
                maxLength={isNew ? 50 : 254}
                autoFocus
                className={field}
              />
            </label>
            {isNew && (
              <>
                <p className="-mt-2 text-[13px] text-muted">Xinra calls you by this name.</p>
                <label className="text-[13px] font-medium">
                  Email
                  <input name="email" type="email" autoComplete="email" required maxLength={254} className={field} />
                </label>
              </>
            )}
            <label className="text-[13px] font-medium">
              Password
              <input
                name="password"
                type="password"
                autoComplete={isNew ? 'new-password' : 'current-password'}
                required
                minLength={8}
                maxLength={128}
                className={field}
              />
            </label>
            {isNew && <p className="-mt-2 text-[13px] text-muted">Use 8 or more characters.</p>}
            {error && (
              <p role="alert" className="rounded-lg bg-fill px-3 py-2 text-sm">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={sending}
              className="main-button h-11"
            >
              {isNew ? 'Create account' : 'Log in'}
            </button>
          </form>

          <p className="mt-6 text-[13px] text-soft">
            {isNew ? 'Do you have an account?' : 'Are you new here?'}{' '}
            <button
              type="button"
              onClick={() => {
                setIsNew(!isNew)
                setError('')
              }}
              className="cursor-pointer font-medium text-tint underline underline-offset-2"
            >
              {isNew ? 'Log in' : 'Create an account'}
            </button>
          </p>
        </div>
      </div>
    </main>
  )
}
