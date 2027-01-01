import { sync, useStore } from '../lib/store.ts'
import { Icon, type IconName } from './icons.tsx'
import { openCapture } from './Capture.tsx'
import { Logo } from './Enso.tsx'

export type Dest = 'dashboard' | 'lists' | 'habits' | 'notes'
const DESTS: Dest[] = ['dashboard', 'lists', 'habits', 'notes']

// Commits waiting to come in (down, left) and changes waiting to go up (up, right).
function useSync() {
  const changes = useStore(s => s.changes)
  const incoming = useStore(s => s.incoming)
  const busy = useStore(s => s.status) === 'syncing'
  const parts = [incoming && `${incoming} to pull`, changes && `${changes} to push`].filter(Boolean)
  const label = busy ? 'syncing' : ['sync', ...parts].join(', ')
  const counts = !busy && (incoming > 0 || changes > 0) && (
    <span className="counts" aria-hidden="true">
      {incoming > 0 && (
        <span className="in">
          <Icon name="down" />
          {incoming}
        </span>
      )}
      {changes > 0 && (
        <span className="out">
          <Icon name="up" />
          {changes}
        </span>
      )}
    </span>
  )
  return { busy, label, counts }
}

// Floating in the top right corner: checks in what changed here, or checks out the latest.
export function SyncButton() {
  const { busy, label, counts } = useSync()
  return (
    <button className="syncbtn" onClick={() => sync()} disabled={busy} aria-busy={busy} aria-label={label}>
      {counts}
      <i>
        <Icon name="sync" />
      </i>
    </button>
  )
}

// On the rail, sync is a row at the foot, above sign out.
function RailSync() {
  const { busy, label, counts } = useSync()
  return (
    <button className="railsync" onClick={() => sync()} disabled={busy} aria-busy={busy} aria-label={label}>
      <Icon name="sync" />
      {busy ? 'syncing' : 'sync'}
      {counts}
    </button>
  )
}

// A place's icon, with how many tasks wait there on its bottom right corner.
function Place({ name, n = 0 }: { name: IconName; n?: number }) {
  return (
    <i className="place">
      <Icon name={name} />
      {n > 0 && (
        <b className="badge" aria-hidden="true">
          {n > 99 ? '99+' : n}
        </b>
      )}
    </i>
  )
}

/** `inbox`: how many wait to be sorted. That is the one number that asks for something. */
const named = (d: Dest, inbox: number) => (d === 'lists' && inbox ? `lists, ${inbox} to sort` : d)

// On the phone, capture is the raised button in the middle. It opens over the page you are on.
export function Nav({ at, inbox }: { at: Dest | null; inbox: number }) {
  const link = (d: Dest) => (
    <a key={d} href={`#/${d}`} aria-current={d === at ? 'page' : undefined} aria-label={named(d, inbox)}>
      <Place name={d} n={d === 'lists' ? inbox : 0} />
    </a>
  )
  return (
    <nav className="nav" aria-label="Main">
      {DESTS.slice(0, 2).map(link)}
      <button className="mid" aria-label="capture" onClick={openCapture}>
        <Place name="capture" />
      </button>
      {DESTS.slice(2).map(link)}
    </nav>
  )
}

export function Rail({ at, inbox, next, habits }: { at: Dest | null; inbox: number; next: number; habits: string }) {
  const counts: Record<Dest, string | number> = { dashboard: next || '', lists: inbox || '', habits, notes: '' }
  return (
    <nav className="rail" aria-label="Main">
      <div className="name">
        <Logo />
        mcos
      </div>
      {DESTS.map(d => (
        <a key={d} href={`#/${d}`} aria-current={d === at ? 'page' : undefined} aria-label={named(d, inbox)}>
          <Icon name={d} />
          <span className="to">{d}</span>
          <span className="c">{counts[d]}</span>
        </a>
      ))}
      <button className="catch" onClick={openCapture} aria-keyshortcuts="c">
        <span className="pb">capture</span>
        <kbd className="c">c</kbd>
      </button>
      <div className="out">
        <RailSync />
        <a href="#/settings">settings</a>
      </div>
    </nav>
  )
}
