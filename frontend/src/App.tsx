import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Icon from './components/Icon'
import Chat from './features/chat/Chat'
import Dashboard from './features/dashboard/Dashboard'
import Book, { type OpenBook } from './features/library/Book'
import Library from './features/library/Library'
import Login from './features/login/Login'
import Settings from './features/settings/Settings'
import { getUser, logOut, type User } from './lib/auth'
import {
  changeConversation,
  type ChatError,
  type ConversationSummary,
  deleteConversation,
  groupChats,
  listConversations,
} from './lib/chat'
import { bookPath, follow, go, readBookPath } from './lib/navigation'
import { place } from './lib/place'
import { isDark, switchTheme, watchTheme } from './lib/theme'

type Screen = 'chat' | 'library' | 'dashboard' | 'settings'

const titles = { chat: 'Xinra', library: 'Library | Xinra', dashboard: 'Costs | Xinra', settings: 'Settings | Xinra' }
const currentScreen = () =>
  (location.pathname.match(/^\/(library|dashboard|settings)(\/|$)/)?.[1] ?? 'chat') as Screen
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
          <p>Xinra is not available. Check that it is running.</p>
          <button type="button" onClick={load} className="button">
            Try again
          </button>
        </div>
      )}
    </main>
  )
}

function Workspace({ name }: User) {
  const dark = useSyncExternalStore(watchTheme, isDark)
  const [screen, setScreen] = useState(currentScreen)
  // A new number opens the chat again. The ID alone cannot do that: a new chat gets it later.
  const [chat, setChat] = useState(() => ({ number: 0, id: chatId() }))
  const [book, setBook] = useState(() => nextBook(null))
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<ConversationSummary[] | null>(null) // null: no search
  const [listVersion, setListVersion] = useState(0)
  const [listFailed, setListFailed] = useState(false)
  const [small, setSmall] = useState(() => localStorage.getItem('sidebar') === 'small') // not for a phone
  const chatList = useRef<HTMLElement>(null)

  const loadList = () => setListVersion((version) => version + 1)
  useEffect(() => {
    listConversations().then(
      (list) => {
        setConversations(list)
        setListFailed(false)
      },
      () => setListFailed(true),
    )
  }, [listVersion])

  useEffect(() => {
    if (!query.trim()) return setFound(null)
    let current = true // an old search can answer after a new one
    const timer = setTimeout(() => {
      listConversations(query.trim()).then(
        (list) => current && setFound(list),
        () => current && setListFailed(true),
      )
    }, 200)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [query, listVersion])

  function resize() {
    localStorage.setItem('sidebar', small ? 'full' : 'small')
    setSmall(!small)
  }

  function update() {
    chatList.current?.hidePopover() // open only on a phone
    setScreen(currentScreen())
    setBook(nextBook)
    // Show a chat in one place only, or the other one keeps old messages.
    const inBook = readBookPath(location)?.chat
    if (inBook) setChat((chat) => (chat.id === inBook ? { number: chat.number + 1, id: null } : chat))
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

  async function change(id: number, values: { title?: string; pinned?: boolean }) {
    try {
      await changeConversation(id, values)
    } catch (error) {
      alert((error as ChatError).message)
    }
    loadList()
  }

  function rename({ id, title }: ConversationSummary) {
    const name = prompt('Name of this chat', title)?.trim().slice(0, 80)
    if (name && name !== title) change(id, { title: name })
  }

  async function remove({ id, title }: ConversationSummary) {
    if (!confirm(`Delete "${title}"? You cannot undo this.`)) return
    try {
      await deleteConversation(id)
    } catch (error) {
      // Not retryable: it is already deleted, for example in another tab.
      if ((error as ChatError).retryable) return alert('Xinra could not delete the chat. Try again.')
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
      return alert('Xinra could not log you out. Try again.')
    }
    location.replace('/') // a new page, so nothing of this user stays in the tab
  }

  // Larger screens show the list of chats, so mark only the open chat there.
  const chatLink = link(chatPath(chat.id), screen === 'chat')
  const title = conversations.find(({ id }) => id === chat.id)?.title
  const label = small ? 'md:sr-only' : ''
  const groups: [string, ConversationSummary[]][] = found ? [['Results', found]] : groupChats(conversations)

  return (
    <div className="flex h-dvh flex-col bg-window text-ink md:flex-row">
      <title>{titles[screen]}</title>

      <header
        className={`flex h-14 shrink-0 items-center gap-2 px-3 md:h-auto md:flex-col md:items-stretch md:gap-4 md:pt-4 md:pb-2 ${small ? 'md:w-14' : 'md:w-60'}`}
      >
        <div className={`flex items-center gap-2 ${small ? 'md:flex-col' : 'md:h-8 md:pl-2'}`}>
          <img src="/icon.svg" alt="" className="size-7" />
          <span className={`text-[15px] font-semibold tracking-[-0.01em] max-md:sr-only ${label}`}>Xinra</span>
          <button
            type="button"
            onClick={resize}
            aria-expanded={!small}
            aria-label="Sidebar"
            title={small ? 'Show the sidebar' : 'Hide the sidebar'}
            className={`icon-button max-md:hidden ${small ? '' : 'ml-auto'}`}
          >
            <Icon name="sidebar" />
          </button>
        </div>

        <button
          type="button"
          onClick={newChat}
          title="New chat"
          className={`icon-button order-last text-[13px] font-medium md:order-none md:border md:border-line md:bg-raised md:text-ink md:hover:bg-sheet ${small ? '' : 'md:w-full md:justify-start md:gap-2 md:px-2'}`}
        >
          <Icon name="compose" />
          <span className={`max-md:sr-only ${label}`}>New chat</span>
        </button>

        {/* A phone has no space for the icons. */}
        <nav aria-label="Screens" className="flex gap-0.5 max-md:*:px-2 max-md:[&_svg]:hidden md:flex-col">
          <a {...chatLink} title="Chat" className={`${chatLink.className} ${chat.id && !small ? 'md:not-hover:bg-transparent!' : ''}`}>
            <Icon name="chat" />
            <span className={label}>Chat</span>
          </a>
          <a {...link('/library', screen === 'library')} title="Library">
            <Icon name="library" />
            <span className={label}>Library</span>
          </a>
          <a {...link('/dashboard', screen === 'dashboard')} title="Costs">
            <Icon name="costs" />
            <span className={label}>Costs</span>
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
          className={`inset-x-3 top-16 bottom-auto m-0 max-h-[70dvh] w-auto flex-col rounded-xl border border-line bg-raised p-2 text-ink shadow-field open:flex md:static md:max-h-none md:min-h-0 md:flex-1 md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none ${small ? 'md:hidden' : 'md:flex'}`}
        >
          <h2 id="chat-list-title" className="sr-only">
            Saved chats
          </h2>
          {conversations.length > 0 && (
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search chats"
              placeholder="Search chats"
              maxLength={200}
              className="mb-3 h-8 w-full shrink-0 rounded-lg bg-fill px-2.5 text-[13px] -outline-offset-2 placeholder:text-muted max-md:h-10 max-md:text-base"
            />
          )}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {listFailed ? (
              <div className="px-2 text-[13px] leading-5 text-soft">
                <p>Xinra could not load your chats.</p>
                <button type="button" onClick={loadList} className="button mt-3">
                  Try again
                </button>
              </div>
            ) : (found ?? conversations).length === 0 ? (
              <p role="status" className="px-2 text-[13px] text-muted">{found ? 'No chat has these words' : 'No chats yet'}</p>
            ) : (
              groups.map(([name, chats]) => (
                <section key={name} className="mb-4">
                  <h3 className="px-2 pb-1 text-xs font-medium text-muted">{name}</h3>
                  <ul className="flex flex-col gap-0.5">
                    {chats.map((conversation) => (
                      <li key={conversation.id} className="group relative">
                        <a 
                          {...(conversation.document_id
                            ? link(
                                bookPath(conversation.document_id, null, conversation.id),
                                conversation.id === (screen === 'chat' ? chat.id : book?.chat.id),
                              )
                            : link(chatPath(conversation.id), screen === 'chat' && conversation.id === chat.id))}
                        >
                          {conversation.document_id && (
                            <span title="Chat about one book" className="text-muted">
                              <Icon name="library" />
                              <span className="sr-only">Chat about one book: </span>
                            </span>
                          )}
                          <span className="truncate pr-6">{conversation.title}</span>
                        </a>
                        <ChatMenu
                          chat={conversation}
                          onPin={() => change(conversation.id, { pinned: !conversation.pinned })}
                          onRename={() => rename(conversation)}
                          onDelete={() => remove(conversation)}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
          <div className="mt-2 flex items-center gap-2 border-t border-line pt-2 pl-2">
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{name}</span>
            <a
              href="/settings"
              onClick={follow}
              aria-label="Settings"
              title="Settings"
              aria-current={screen === 'settings' ? 'page' : undefined}
              className="icon-button aria-[current]:bg-fill-strong aria-[current]:text-ink"
            >
              <Icon name="settings" />
            </a>
            <button
              type="button"
              onClick={switchTheme}
              aria-label={dark ? 'Light mode' : 'Dark mode'}
              title={dark ? 'Light mode' : 'Dark mode'}
              className="icon-button"
            >
              <Icon name={dark ? 'sun' : 'moon'} />
            </button>
            <button type="button" onClick={leave} aria-label="Log out" title="Log out" className="icon-button">
              <Icon name="logout" />
            </button>
          </div>
        </nav>
      </header>

      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-sheet max-md:border-t max-md:border-line md:my-2 md:mr-2 md:rounded-xl md:border md:border-line md:shadow-sheet">
        {/* The chat stays in the page, so its messages and scroll position are not lost. */}
        <main className={`absolute inset-0 flex flex-col ${screen === 'chat' ? '' : 'invisible'}`}>
          <h1 className={title ? 'shrink-0 truncate border-b border-line px-4 py-2.5 text-[13px] leading-5 font-medium md:px-6' : 'sr-only'}>
            {title ?? 'Chat'}
          </h1>
          <div className="min-h-0 flex-1">
            <Chat key={chat.number} name={name} id={chat.id} onStarted={started} visible={screen === 'chat'} />
          </div>
        </main>
        {screen !== 'chat' && (
          <div className="absolute inset-0 overflow-y-auto">
            {screen === 'dashboard' ? (
              <Dashboard />
            ) : screen === 'settings' ? (
              <Settings />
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

type MenuProps = { chat: ConversationSummary; onPin: () => void; onRename: () => void; onDelete: () => void }

function ChatMenu({ chat, onPin, onRename, onDelete }: MenuProps) {
  const id = `chat-menu-${chat.id}`
  const button = useRef<HTMLButtonElement>(null)
  const item = {
    type: 'button' as const,
    popoverTarget: id,
    popoverTargetAction: 'hide' as const,
    className:
      'flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-[13px] text-soft transition-colors hover:bg-fill hover:text-ink max-md:h-10 max-md:text-sm',
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={`Options for ${chat.title}`}
        title="Options"
        className="icon-button absolute top-0 right-0 hover:bg-transparent group-hover:opacity-100 focus-visible:opacity-100 pointer-fine:opacity-0"
      >
        <Icon name="more" />
      </button>
      <div
        id={id}
        popover="auto"
        // Before it opens, so it does not jump. The size is that of the largest version.
        onBeforeToggle={({ currentTarget }) => place(currentTarget, button.current!.getBoundingClientRect(), 144, 130)}
        className="inset-auto m-0 w-36 rounded-xl border border-line bg-raised p-1 shadow-field"
      >
        <button {...item} onClick={onPin}>
          <Icon name="pin" />
          {chat.pinned ? 'Unpin' : 'Pin'}
        </button>
        <button {...item} onClick={onRename}>
          <Icon name="edit" />
          Rename
        </button>
        <button {...item} onClick={onDelete}>
          <Icon name="delete" />
          Delete
        </button>
      </div>
    </>
  )
}
