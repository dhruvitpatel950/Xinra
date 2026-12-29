export type Theme = 'light' | 'dark'

const barColors = ['#fbfcfe', '#151c26'] // --color-sheet in index.css, light and dark
const watchers = new Set<() => void>()
const system = () => matchMedia('(prefers-color-scheme: dark)')

/** null: follow the system. */
export const chosenTheme = () => localStorage.getItem('theme') as Theme | null

export function isDark(): boolean {
  const chosen = chosenTheme()
  return chosen ? chosen === 'dark' : system().matches
}

export function applyTheme() {
  const chosen = chosenTheme()
  document.documentElement.dataset.theme = chosen ?? 'system'
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta, index) => {
    meta.content = barColors[chosen ? Number(isDark()) : index]
  })
}

export function chooseTheme(theme: Theme | null) {
  if (theme) localStorage.setItem('theme', theme)
  else localStorage.removeItem('theme')
  applyTheme()
  watchers.forEach((watcher) => watcher())
}

export function watchTheme(watcher: () => void) {
  const query = system()
  watchers.add(watcher)
  query.addEventListener('change', watcher)
  return () => {
    watchers.delete(watcher)
    query.removeEventListener('change', watcher)
  }
}
