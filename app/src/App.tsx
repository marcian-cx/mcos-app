import './styles/habits.css'
import { useEffect, useState } from 'react'
import { today } from './lib/dates.ts'
import { count, dueToday, skipped, tickedToday } from './lib/derive.ts'
import { signIn, signedIn } from './lib/github.ts'
import { dismissParked, useStore } from './lib/store.ts'
import { Dashboard } from './screens/Dashboard.tsx'
import { Habits } from './screens/Habits.tsx'
import { Lists, type Shown } from './screens/Lists.tsx'
import { Manage } from './screens/Manage.tsx'
import { Notes } from './screens/Notes.tsx'
import { Review } from './screens/Review.tsx'
import { Settings } from './screens/Settings.tsx'
import { SignIn } from './screens/SignIn.tsx'
import { Capture, openCapture } from './ui/Capture.tsx'
import { Nav, Rail, SyncButton, type Dest } from './ui/Nav.tsx'
import { Toast } from './ui/Toast.tsx'

type Route = 'dashboard' | 'lists' | 'habits' | 'manage' | 'review' | 'notes' | 'settings'
const ROUTES: Route[] = ['dashboard', 'lists', 'habits', 'manage', 'review', 'notes', 'settings']

// #/inbox is the first of the lists. #/capture, the icon's shortcut, opens capture over the dashboard.
const here = () => location.hash.replace(/^#\/?/, '').split('?')[0]
function readHash(): Route {
  const r = here()
  if (r === 'inbox') return 'lists'
  return ROUTES.includes(r as Route) ? (r as Route) : 'dashboard'
}

function useMedia(q: string): boolean {
  const [m, setM] = useState(() => matchMedia(q).matches)
  useEffect(() => {
    const mq = matchMedia(q)
    const f = () => setM(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [q])
  return m
}

// The on-screen keyboard shrinks the visual viewport; hide the nav while it's up.
function useKeyboard(): boolean {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    let tallest = vv.height
    const f = () => {
      tallest = Math.max(tallest, vv.height)
      setOpen(tallest - vv.height > 150)
    }
    vv.addEventListener('resize', f)
    return () => vv.removeEventListener('resize', f)
  }, [])
  return open
}

export function App({ signInFailed }: { signInFailed: boolean }) {
  const [route, setRoute] = useState<Route>(readHash)
  const [list, setList] = useState<Shown>('inbox')
  const [project, setProject] = useState<string | null>(null)
  const desk = useMedia('(min-width: 1024px)')
  const tablet = useMedia('(min-width: 700px) and (max-width: 1023px)')
  const keyboard = useKeyboard()
  const data = useStore(s => s.view)
  const status = useStore(s => s.status)
  const parked = useStore(s => s.parked)

  useEffect(() => {
    const f = () => {
      if (here() === 'inbox') setList('inbox')
      if (here() === 'capture') {
        history.replaceState(null, '', '#/dashboard')
        openCapture()
      }
      setRoute(readHash())
    }
    f()
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])

  if (!signedIn() && data.tasks.length === 0 && data.habits.length === 0)
    return <SignIn failed={signInFailed} />

  const inbox = count(data, 'inbox')
  const day = today()
  const due = dueToday(data, day)
  const habitsLabel = `${due.filter(h => tickedToday(data, h, day)).length} of ${due.filter(h => !skipped(data, h, day)).length}`
  const at: Dest | null =
    route === 'manage' ? 'habits' : route === 'review' ? 'lists' : route === 'settings' ? null : route
  const focused = route === 'review'
  const go = (r: Route) => (location.hash = `#/${r}`)

  let screen
  if (route === 'review') screen = <Review exit={() => go('lists')} />
  else if (route === 'habits') screen = <Habits desk={desk} tablet={tablet} />
  else if (route === 'manage') screen = <Manage tablet={tablet} />
  else if (route === 'notes') screen = <Notes />
  else if (route === 'settings') screen = <Settings />
  else if (route === 'lists') screen = <Lists list={list} go={setList} desk={desk} />
  else screen = <Dashboard project={project} go={setProject} desk={desk} />

  return (
    <div className="app">
      {desk && <Rail at={at} inbox={inbox} next={count(data, 'next')} habits={habitsLabel} />}
      <main className="screen" key={route}>
        <div className="page">{screen}</div>
        {!desk && !focused && <SyncButton />}
        <div className="foot">
          {status === 'signedout' && (
            <div className="toast notice">
              <span className="m">signed out · changes wait on this device</span>
              <button className="tap" onClick={signIn}>
                <span className="ul">sign in</span>
              </button>
            </div>
          )}
          {status === 'parked' && (
            <div className="toast notice">
              <span className="m">conflict · your changes are on {parked} · main pulled</span>
              <button className="tap" onClick={dismissParked}>
                <span className="ul">ok</span>
              </button>
            </div>
          )}
          {(status === 'offline' || status === 'error') && (
            <div className="toast notice">
              <span className="m">
                {status === 'offline'
                  ? 'offline · sync when connected'
                  : "sync didn't finish · try again"}
              </span>
            </div>
          )}
          <Toast />
          {!desk && !focused && !keyboard && <Nav at={at} inbox={inbox} />}
        </div>
      </main>
      <Capture />
    </div>
  )
}
