import { useEffect, useRef, useState } from 'react'
import Icon from './components/Icon'
import Mark from './components/Mark'
import Chat from './features/chat/Chat'
import Dashboard from './features/dashboard/Dashboard'
import Book, { type OpenBook } from './features/library/Book'
import Library from './features/library/Library'
import Login from './features/login/Login'
import { getUser, logOut, type User } from './lib/auth'
import { type ChatError, type ConversationSummary, deleteConversation, listConversations } from './lib/chat'
import { bookPath, follow, go, readBookPath } from './lib/navigation'

type Screen = 'chat' | 'library' | 'dashboard'

const titles = { chat: 'Athena', library: 'Library | Athena', dashboard: 'Costs | Athena' }
const currentScreen = () =>
  (location.pathname.match(/^\/(library|dashboard)(\/|$)/)?.[1] ?? 'chat') as Screen
const chatId = () => Number(location.pathname.match(/^\/chat\/(\d+)\/?$/)?.[1]) || null
const chatPath = (id: number | null) => (id ? `/chat/${id}` : '/')

/** Read the address. The page and the chat stay if the address of the same book does not name them. */
function nextBook(open: OpenBook | null): OpenBook | null {
  const place = readBookPath(location)
  if (!place) return null
  const same = open?.id === place.id ? open : null
  const sameChat = same && (!place.chat || place.chat === same.chat.id)
  return {
    id: place.id,
    page: place.page ?? same?.page ?? null,
    visit: (open?.visit ?? 0) + (!same || place.page ? 1 : 0),
    chat: sameChat ? same.chat : { number: (open?.chat.number ?? 0) + 1, id: place.chat },
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>()
  const [failed, setFailed] = useState(false)

  function load() {
    setFailed(false)
    getUser().then(setUser, () => setFailed(true))
  }
  useEffect(load, [])

  if (user) return <Workspace name={user.name} />
  if (user === null) return <Login onLogin={setUser} />
  return (
    <main className="min-h-dvh bg-sheet p-4 text-ink">
      {failed && (
        <div role="alert" className="notice mx-auto max-w-[720px]">
          <p>Athena is not available. Check that it is running.</p>
          <button type="button" onClick={load} className="button">
            Try again
          </button>
        </div>
      )}
    </main>
  )
}

function Workspace({ name }: User) {
  const [screen, setScreen] = useState(currentScreen)
  // A new number opens the chat again. The ID alone cannot do that: a new chat gets it later.
  const [chat, setChat] = useState(() => ({ number: 0, id: chatId() }))
  const [book, setBook] = useState(() => nextBook(null))
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [listFailed, setListFailed] = useState(false)
  const chatList = useRef<HTMLElement>(null)

  function loadList() {
    listConversations().then(
      (list) => {
        setConversations(list)
        setListFailed(false)
      },
      () => setListFailed(true),
    )
  }
  useEffect(loadList, [])

  function update() {
    chatList.current?.hidePopover() // open only on a phone
    setScreen(currentScreen())
    setBook(nextBook)
    if (currentScreen() !== 'chat') return
    const id = chatId()
    setChat((chat) => (chat.id === id ? chat : { number: chat.number + 1, id }))
  }

  useEffect(() => {
    addEventListener('popstate', update)
    return () => removeEventListener('popstate', update)
  }, [])

  function newChat() {
    setChat((chat) => ({ number: chat.number + 1, id: null }))
    go('/')
  }

  function started(id: number) {
    if (currentScreen() === 'chat') history.replaceState(null, '', chatPath(id))
    setChat((chat) => ({ ...chat, id }))
    loadList()
  }

  function setBookChat(id: number | null) {
    setBook((book) => book && { ...book, chat: { number: book.chat.number + (id ? 0 : 1), id } })
  }

  async function remove({ id, title }: ConversationSummary) {
    if (!confirm(`Delete "${title}"? You cannot undo this.`)) return
    try {
      await deleteConversation(id)
    } catch (error) {
      // Not retryable: it is already deleted, for example in another tab.
      if ((error as ChatError).retryable) return alert('Athena could not delete the chat. Try again.')
    }
    loadList()
    if (chatId() === id) history.replaceState(null, '', '/')
    setChat((chat) => (chat.id === id ? { number: chat.number + 1, id: null } : chat))
    if (book?.chat.id === id) setBookChat(null)
  }

  function link(path: string, current: boolean) {
    return {
      href: path,
      'aria-current': current ? ('page' as const) : undefined,
      onClick: follow,
      className:
        'flex h-8 min-w-0 items-center gap-2 rounded-lg px-2 text-[13px] text-soft transition-colors hover:bg-fill aria-[current]:bg-fill-strong aria-[current]:font-medium aria-[current]:text-ink max-md:h-10 max-md:text-sm',
    }
  }

  async function leave() {
    try {
      await logOut()
    } catch {
      return alert('Athena could not log you out. Try again.')
    }
    location.replace('/') // a new page, so nothing of this user stays in the tab
  }

  // Larger screens show the list of chats, so mark only the open chat there.
  const chatLink = link(chatPath(chat.id), screen === 'chat')

  return (
    <div className="flex h-dvh flex-col bg-window text-ink md:flex-row">
      <title>{titles[screen]}</title>

      <header className="flex h-14 shrink-0 items-center gap-2 px-3 md:relative md:h-auto md:w-60 md:flex-col md:items-stretch md:gap-5 md:pt-4 md:pb-2">
        <div className="flex items-center gap-2 md:h-8 md:px-2">
          <Mark className="size-5" />
          <span className="text-[15px] font-semibold tracking-[-0.01em] max-md:sr-only">Athena</span>
        </div>

        <button
          type="button"
          onClick={newChat}
          aria-label="New chat"
          title="New chat"
          className="icon-button order-last md:absolute md:top-4 md:right-3 md:order-none"
        >
          <Icon name="compose" />
        </button>

        {/* A phone has no space for the icons. */}
        <nav aria-label="Screens" className="flex gap-0.5 max-md:*:px-2 max-md:[&_svg]:hidden md:flex-col">
          <a {...chatLink} className={`${chatLink.className} ${chat.id ? 'md:not-hover:bg-transparent!' : ''}`}>
            <Icon name="chat" />
            Chat
          </a>
          <a {...link('/library', screen === 'library')}>
            <Icon name="library" />
            Library
          </a>
          <a {...link('/dashboard', screen === 'dashboard')}>
            <Icon name="costs" />
            Costs
          </a>
        </nav>

        <button type="button" popoverTarget="chat-list" className="icon-button ml-auto md:hidden">
          <Icon name="list" />
          <span className="sr-only">Saved chats and account</span>
        </button>
        {/* On a phone this opens over the page. On a larger screen it is always visible. */}
        <nav
          ref={chatList}
          id="chat-list"
          popover="auto"
          aria-labelledby="chat-list-title"
          className="inset-x-3 top-16 bottom-auto m-0 max-h-[70dvh] w-auto flex-col rounded-xl border border-line bg-raised p-2 text-ink shadow-field open:flex md:static md:flex md:max-h-none md:min-h-0 md:flex-1 md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none"
        >
          <div className="min-h-0 flex-1 overflow-y-auto">
            <h2 id="chat-list-title" className="px-2 pb-1.5 text-xs font-medium text-muted">
              Saved chats
            </h2>
            {listFailed ? (
              <div className="px-2 text-[13px] leading-5 text-soft">
                <p>Athena could not load your chats.</p>
                <button type="button" onClick={loadList} className="button mt-3">
                  Try again
                </button>
              </div>
            ) : conversations.length === 0 ? (
              <p className="px-2 text-[13px] text-muted">No chats yet</p>
            ) : (
              <ul className="flex flex-col gap-0.5">
                {conversations.map((conversation) => (
                  <li key={conversation.id} className="group relative">
                    <a 
                      {...(conversation.document_id
                        ? link(bookPath(conversation.document_id, null, conversation.id), conversation.id === book?.chat.id)
                        : link(chatPath(conversation.id), screen === 'chat' && conversation.id === chat.id))}
                    >
                      <span className="truncate pr-6">{conversation.title}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => remove(conversation)}
                      aria-label={`Delete ${conversation.title}`}
                      title="Delete"
                      className="icon-button absolute top-0 right-0 hover:bg-transparent group-hover:opacity-100 focus-visible:opacity-100 pointer-fine:opacity-0"
                    >
                      <Icon name="delete" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="mt-2 flex items-center gap-2 border-t border-line pt-2 pl-2">
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{name}</span>
            <button type="button" onClick={leave} aria-label="Log out" title="Log out" className="icon-button">
              <Icon name="logout" />
            </button>
          </div>
        </nav>
      </header>

      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-sheet max-md:border-t max-md:border-line md:my-2 md:mr-2 md:rounded-xl md:border md:border-line md:shadow-sheet">
        {/* The chat stays in the page, so its messages and scroll position are not lost. */}
        <main className={`absolute inset-0 ${screen === 'chat' ? '' : 'invisible'}`}>
          <h1 className="sr-only">Chat</h1>
          <Chat key={chat.number} name={name} id={chat.id} onStarted={started} />
        </main>
        {screen !== 'chat' && (
          <div className="absolute inset-0 overflow-y-auto">
            {screen === 'dashboard' ? (
              <Dashboard />
            ) : book ? (
              <Book
                key={book.id}
                open={book}
                name={name}
                onNewChat={() => setBookChat(null)}
                onStarted={(id) => {
                  setBookChat(id)
                  loadList()
                }}
                onDeleted={() => {
                  loadList()
                  go('/library')
                }}
              />
            ) : (
              <Library />
            )}
          </div>
        )}
      </div>
    </div>
  )
}
