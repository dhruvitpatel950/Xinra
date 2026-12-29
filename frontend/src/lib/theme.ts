type Theme = 'light' | 'dark'

const barColors = ['#f5f5f7', '#161618'] // --color-window in index.css, light and dark
const watchers = new Set<() => void>()
const system = () => matchMedia('(prefers-color-scheme: dark)')

/** What to save for the other theme: nothing if the system already has it, so Xinra follows the system again. */
export function otherTheme(dark: boolean, systemDark: boolean): Theme | null {
  if (dark !== systemDark) return null
  return dark ? 'light' : 'dark'
}

export function isDark(): boolean {
  const chosen = localStorage.getItem('theme')
  return chosen ? chosen === 'dark' : system().matches
}

export function applyTheme() {
  const chosen = localStorage.getItem('theme')
  document.documentElement.dataset.theme = chosen ?? 'system'
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta, index) => {
    meta.content = barColors[chosen ? Number(isDark()) : index]
  })
}

export function switchTheme() {
  const theme = otherTheme(isDark(), system().matches)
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
