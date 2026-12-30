import { useEffect, useState } from 'react'
import { today } from '../lib/dates.ts'
import { count, dueToday, skipped, tickedToday } from '../lib/derive.ts'
import { signIn, signedIn } from '../lib/github.ts'
import { dismissParked, useStore } from '../lib/store.ts'
import { Capture } from './screens/Capture.tsx'
import { Habits } from './screens/Habits.tsx'
import { Inbox, InboxBody } from './screens/Inbox.tsx'
import { ListBody, Lists, Switcher, type Shown } from './screens/Lists.tsx'
import { Manage } from './screens/Manage.tsx'
import { Notes } from './screens/Notes.tsx'
import { Review } from './screens/Review.tsx'
import { Settings } from '../screens/Settings.tsx'
import { SignIn } from './screens/SignIn.tsx'
import { HowCard, HowLink } from './ui/How.tsx'
import { Nav, Rail, SyncButton, type Dest } from './ui/Nav.tsx'
import { Toast } from './ui/Toast.tsx'

type Route = 'capture' | 'inbox' | 'lists' | 'habits' | 'manage' | 'review' | 'notes' | 'settings'
const ROUTES: Route[] = ['capture', 'inbox', 'lists', 'habits', 'manage', 'review', 'notes', 'settings']

function readHash(): Route {
  const r = location.hash.replace(/^#\/?/, '').split('?')[0] as Route
  return ROUTES.includes(r) ? r : 'capture'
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
  const [list, setList] = useState<Shown>('next')
  const desk = useMedia('(min-width: 1024px)')
  const keyboard = useKeyboard()
  const data = useStore(s => s.view)
  const status = useStore(s => s.status)
  const parked = useStore(s => s.parked)

  useEffect(() => {
    const f = () => setRoute(readHash())
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])

  if (!signedIn() && data.tasks.length === 0 && data.habits.length === 0)
    return <SignIn failed={signInFailed} />

  const inbox = count(data, 'inbox')
  const waiting = { inbox, lists: count(data, 'next') + count(data, 'waiting') + count(data, 'someday') }
  const day = today()
  const due = dueToday(data, day)
  const habitsLabel = `${due.filter(h => tickedToday(data, h, day)).length} of ${due.filter(h => !skipped(data, h, day)).length}`
  const at: Dest | null =
    route === 'settings' ? null : route === 'manage' ? 'habits' : route === 'review' ? null : route
  const focused = route === 'review'
  const go = (r: Route) => (location.hash = `#/${r}`)

  let screen
  if (route === 'review') screen = <Review exit={() => go('lists')} />
  else if (route === 'habits') screen = <Habits desk={desk} />
  else if (route === 'manage') screen = <Manage />
  else if (route === 'notes') screen = <Notes />
  else if (route === 'settings') screen = <Settings />
  else if (desk)
    screen = (
      <div className="scroll desk">
        <div className="head">
          <div className="top">
            <h1 className="m">capture</h1>
            <HowLink />
          </div>
        </div>
        <HowCard />
        <Capture desk />
        <div className="cols">
          <div>
            <div className="head">
              <h1 className="m">inbox · {inbox} to sort</h1>
            </div>
            <InboxBody head={false} />
          </div>
          <div>
            <div className="head">
              <div className="top">
                <h1 className="m">lists</h1>
                <a className="tap" href="#/review">
                  <span className="box">review ›</span>
                </a>
              </div>
            </div>
            <div style={{ padding: '20px 0 0' }}>
              <Switcher list={list} go={setList} />
            </div>
            <ListBody list={list} head={false} />
          </div>
        </div>
      </div>
    )
  else if (route === 'inbox') screen = <Inbox />
  else if (route === 'lists') screen = <Lists list={list} go={setList} />
  else screen = <Capture />

  return (
    <div className="app">
      {desk && !focused && <Rail at={at} waiting={waiting} habits={habitsLabel} />}
      <main className="screen" key={route}>
        {screen}
        {!desk && !focused && <SyncButton />}
        <div className="foot">
          {status === 'signedout' && (
            <div className="toast">
              <span className="m">signed out · changes wait on this device</span>
              <button className="tap" onClick={signIn}>
                <span className="box">sign in ›</span>
              </button>
            </div>
          )}
          {status === 'parked' && (
            <div className="toast">
              <span className="m">conflict · your changes are on {parked} · main pulled</span>
              <button className="tap" onClick={dismissParked}>
                <span className="box">ok</span>
              </button>
            </div>
          )}
          {(status === 'offline' || status === 'error') && (
            <div className="toast">
              <span className="m">
                {status === 'offline'
                  ? 'offline · sync when connected'
                  : "sync didn't finish · try again"}
              </span>
            </div>
          )}
          <Toast />
          {!desk && !focused && !keyboard && <Nav at={at} waiting={waiting} />}
        </div>
      </main>
    </div>
  )
}
