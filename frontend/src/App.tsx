import { useEffect, useRef, useState } from 'react'
import Icon from './components/Icon'
import Agents from './features/agents/Agents'
import Chat from './features/chat/Chat'
import Home from './features/chat/Home'
import Book, { type OpenBook } from './features/library/Book'
import Library from './features/library/Library'
import Login from './features/login/Login'
import Settings from './features/settings/Settings'
import Usage from './features/usage/Usage'
import { getUser, type User } from './lib/auth'
import {
  changeConversation,
  type ChatError,
  type ConversationSummary,
  deleteConversation,
  groupChats,
  listConversations,
  recentChats,
} from './lib/chat'
import { bookPath, follow, go, readBookPath } from './lib/navigation'
import { place } from './lib/place'

type Screen = 'chat' | 'agents' | 'library' | 'settings' | 'usage'

const titles = {
  chat: 'Xinra',
  agents: 'Agents | Xinra',
  library: 'Books | Xinra',
  settings: 'Settings | Xinra',
  usage: 'Usage | Xinra',
}
const currentScreen = () =>
  (location.pathname.match(/^\/(agents|library|settings|usage)(\/|$)/)?.[1] ?? 'chat') as Screen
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
    chunk: place.page ? place.chunk : (same?.chunk ?? null),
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
  const [screen, setScreen] = useState(currentScreen)
  // A new number opens the chat again. The ID alone cannot do that: a new chat gets it later.
  const [chat, setChat] = useState(() => ({ number: 0, id: chatId() }))
  const [book, setBook] = useState(() => nextBook(null))
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [allChats, setAllChats] = useState(false)
  const [query, setQuery] = useState<string | null>(null) // null: the search box is closed
  const [found, setFound] = useState<ConversationSummary[] | null>(null) // null: no search
  const [listVersion, setListVersion] = useState(0)
  const [listFailed, setListFailed] = useState(false)
  const [small, setSmall] = useState(() => localStorage.getItem('sidebar') === 'small') // not for a phone
  const sidebar = useRef<HTMLElement>(null)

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
    if (!query?.trim()) return setFound(null)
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
    sidebar.current?.hidePopover() // open only on a phone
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
    }
  }

  const inAgents = screen === 'agents' || screen === 'library'
  const inSettings = screen === 'settings' || screen === 'usage'
  const title = conversations.find(({ id }) => id === chat.id)?.title
  const groups: [string, ConversationSummary[]][] = found
    ? [['Results', found]]
    : allChats
      ? groupChats(conversations)
      : recentChats(conversations)

  return (
    <div
      className="flex h-dvh flex-col bg-window text-ink md:flex-row"
    >
      <title>{titles[screen]}</title>

      {/* On a phone the sidebar opens over the page, and the bar at the bottom changes the screen. */}
      <header
        ref={sidebar}
        id="sidebar"
        popover="auto"
        className={`inset-y-0 right-auto left-0 m-0 h-dvh max-h-none w-72 flex-col overflow-hidden rounded-r-[22px] border border-line bg-panel px-2.5 pt-3.5 pb-2.5 text-ink shadow-field open:flex backdrop:bg-black/35 md:static md:my-2.5 md:ml-2.5 md:flex md:h-auto md:shrink-0 md:rounded-[22px] ${small ? 'md:w-16' : 'md:w-66'}`}
      >
        <div className={`flex shrink-0 items-center ${small ? 'md:flex-col md:gap-1' : 'pl-2'}`}>
          <a
            {...link(chatPath(chat.id), false)}
            title="Open the chat"
            className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-xl ${small ? 'md:mb-2' : ''}`}
          >
            <img src="/icon.svg" alt="" className="size-7.5 shrink-0" />
            <span className={`text-[17px] font-[650] tracking-[-0.02em] ${small ? 'md:sr-only' : ''}`}>Xinra</span>
          </a>
          <button
            type="button"
            onClick={resize}
            aria-expanded={!small}
            aria-label="Sidebar"
            title={small ? 'Show the sidebar' : 'Hide the sidebar'}
            className="icon-button max-md:hidden"
          >
            <Icon name="sidebar" />
          </button>
          <button
            type="button"
            onClick={() => setQuery(query === null ? '' : null)}
            aria-expanded={query !== null}
            aria-label="Search chats"
            title="Search chats"
            className={`icon-button text-tint ${small ? 'md:hidden' : ''}`}
          >
            <Icon name="search" />
          </button>
          <button type="button" onClick={newChat} aria-label="New chat" title="New chat" className="icon-button text-tint">
            <Icon name="compose" />
          </button>
        </div>

        <nav aria-label="Main" className="mt-2.5 max-md:hidden">
          <a {...link('/agents', inAgents)} title="Agents" className={`sidebar-row h-10 text-[15px] ${small ? 'justify-center' : ''}`}>
            <Icon name="agents" />
            <span className={small ? 'sr-only' : ''}>Agents</span>
          </a>
        </nav>

        <nav aria-label="Chats" className={`mt-3 flex min-h-0 flex-1 flex-col ${small ? 'md:invisible' : ''}`}>
          {query !== null && (
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return
                event.preventDefault() // on a phone, Escape would also close the sidebar
                setQuery(null)
              }}
              aria-label="Words in a chat"
              placeholder="Search chats"
              autoFocus
              maxLength={200}
              className="mb-3 h-9 w-full shrink-0 rounded-xl bg-fill px-3 text-sm -outline-offset-2 placeholder:text-muted max-md:h-11 max-md:text-base"
            />
          )}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {listFailed ? (
              <div className="px-2.5 text-sm leading-5 text-soft">
                <p>Xinra could not load your chats.</p>
                <button type="button" onClick={loadList} className="button mt-3">
                  Try again
                </button>
              </div>
            ) : (found ?? conversations).length === 0 ? (
              <p role="status" className="px-2.5 text-sm text-muted">
                {found ? 'No chat has these words' : 'No chats yet'}
              </p>
            ) : (
              groups.map(([name, chats]) => (
                <section key={name} className="mb-4">
                  <h2 className="px-2.5 pb-1 text-[13px] font-semibold text-muted">{name}</h2>
                  <ul>
                    {chats.map((conversation) => (
                      <li key={conversation.id} className="group relative">
                        <a
                          {...(conversation.document_id
                            ? link(
                                bookPath(conversation.document_id, null, conversation.id),
                                conversation.id === (screen === 'chat' ? chat.id : book?.chat.id),
                              )
                            : link(chatPath(conversation.id), screen === 'chat' && conversation.id === chat.id))}
                          className="sidebar-row h-9 pr-9 text-sm text-soft max-md:pr-11"
                        >
                          <span className="truncate">{conversation.title}</span>
                          {conversation.document_id && (
                            <span title="Chat about one book" className="size-1.5 shrink-0 rounded-full bg-[#b0815a]">
                              <span className="sr-only">(chat about one book)</span>
                            </span>
                          )}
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
            {!found && !listFailed && (allChats || recentChats(conversations).flatMap(([, chats]) => chats).length < conversations.length) && (
              <button type="button" onClick={() => setAllChats(!allChats)} className="sidebar-row -mt-3 h-9 text-sm text-tint">
                {allChats ? 'Fewer chats' : 'All chats'}
              </button>
            )}
          </div>
        </nav>

        <div className="mt-2 border-t border-line pt-2 max-md:hidden">
          <a {...link('/settings', inSettings)} title="Settings" className={`sidebar-row h-11 text-[15px] ${small ? 'justify-center px-0' : ''}`}>
            <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-tint text-[13px] font-semibold text-on-tint">
              {[...name][0].toUpperCase()}
            </span>
            <span className={small ? 'sr-only' : 'truncate'}>
              {name}
              <span className="sr-only">, settings</span>
            </span>
          </a>
        </div>
      </header>

      {/* Only the page has the color of its agent. The frame around it is always Xinra. */}
      <div
        className={`relative min-h-0 min-w-0 flex-1 overflow-hidden bg-sheet text-ink transition-colors duration-300 motion-reduce:transition-none md:m-2.5 md:rounded-[22px] md:border md:border-line md:shadow-field ${screen === 'library' ? 'bronze' : ''}`}
      >
        {/* The chat stays in the page, so its messages and scroll position are not lost. */}
        <main className={`absolute inset-0 flex flex-col ${screen === 'chat' ? '' : 'invisible'}`}>
          <div className={`flex h-12 shrink-0 items-center px-1.5 md:px-6 ${title || chat.id ? '' : 'md:sr-only'}`}>
            <button type="button" popoverTarget="sidebar" aria-label="Chats" className="icon-button text-tint md:hidden">
              <Icon name="list" />
            </button>
            <h1 className={`min-w-0 flex-1 truncate text-center text-[15px] font-semibold ${title ? '' : 'opacity-0'}`}>{title ?? 'Chat'}</h1>
            <button type="button" onClick={newChat} aria-label="New chat" className="icon-button text-tint md:hidden">
              <Icon name="compose" />
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <Chat key={chat.number} name={name} id={chat.id} onStarted={started} onNamed={loadList}>
              <Home visible={screen === 'chat'} lastChat={conversations[0]} />
            </Chat>
          </div>
        </main>
        {screen !== 'chat' && (
          <div className="absolute inset-0 overflow-y-auto">
            {screen === 'agents' ? (
              <Agents />
            ) : screen === 'usage' ? (
              <Usage />
            ) : screen === 'settings' ? (
              <Settings name={name} />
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
                onNamed={loadList}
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

      <nav aria-label="Screens" className="flex shrink-0 border-t border-line bg-panel px-3 py-1 md:hidden">
        <a {...link(chatPath(chat.id), screen === 'chat')} className="tab">
          <Icon name="chat" />
          Chat
        </a>
        <a {...link('/agents', inAgents)} className="tab">
          <Icon name="agents" />
          Agents
        </a>
        <a {...link('/settings', inSettings)} className="tab">
          <Icon name="person" />
          <span className="max-w-full truncate">{name}</span>
        </a>
      </nav>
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
      'flex h-9 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-soft transition-colors hover:bg-fill hover:text-ink max-md:h-11',
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={`Options for ${chat.title}`}
        title="Options"
        className="icon-button absolute top-0 right-0 text-inherit hover:bg-transparent group-hover:opacity-100 focus-visible:opacity-100 pointer-fine:opacity-0"
      >
        <Icon name="more" />
      </button>
      <div
        id={id}
        popover="auto"
        // Before it opens, so it does not jump. The size is that of the largest version.
        onBeforeToggle={({ currentTarget }) => place(currentTarget, button.current!.getBoundingClientRect(), 144, 142)}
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
