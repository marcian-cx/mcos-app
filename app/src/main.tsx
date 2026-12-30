import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { design } from './lib/design.ts'
import { finishSignIn } from './lib/github.ts'
import { load, pullOnOpen } from './lib/store.ts'

// Paper or Ink, following the system setting.
const dark = matchMedia('(prefers-color-scheme: dark)')
const theme = () => {
  document.documentElement.dataset.theme = dark.matches ? 'dark' : 'light'
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg)
}
dark.addEventListener('change', theme)

// A new version takes over as soon as it's installed: reload so this page runs
// it, never old code (old code once synced without the conflict check). The
// data is in IndexedDB, so a reload loses nothing. Coming back to the app
// checks for a new version too.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  let had = !!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (had) location.reload()
    had = true
  })
  navigator.serviceWorker.register('/sw.js').then(reg =>
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update()
    }),
  )
}

async function start() {
  // Two designs on trial, one set of data: only the chosen one is loaded.
  const { App } = design() === 'paper' ? await import('./paper.ts') : await import('./classic/index.ts')
  theme()
  let failed = false
  await load()
  if (import.meta.env.DEV && location.search.includes('local')) {
    const { localData } = await import('./lib/dev.ts')
    const { showLocal } = await import('./lib/store.ts')
    showLocal(localData())
  }
  if (import.meta.env.DEV && location.search.includes('look')) {
    const { lookData } = await import('./lib/look.ts')
    const { showLocal } = await import('./lib/store.ts')
    showLocal(lookData())
  }
  try {
    await finishSignIn()
  } catch {
    failed = true
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App signInFailed={failed} />
    </StrictMode>,
  )
  pullOnOpen()
}
start()
