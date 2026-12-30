import { signOut } from '../lib/github.ts'
import { sync, useStore } from '../lib/store.ts'
import { Icon, type IconName } from './icons.tsx'

export type Dest = 'capture' | 'inbox' | 'lists' | 'habits' | 'notes'
const DESTS: Dest[] = ['capture', 'inbox', 'lists', 'habits', 'notes']
// On the phone, capture is the raised button in the middle.
const PHONE: Dest[] = ['inbox', 'lists', 'capture', 'habits', 'notes']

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

// On the rail, sync is a filled button under the links.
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

export type Waiting = { inbox: number; lists: number }

function named(d: Dest, waiting: Waiting): string {
  if (d === 'inbox') return `inbox, ${waiting.inbox} to sort`
  if (d === 'lists') return `lists, ${waiting.lists} ${waiting.lists === 1 ? 'task' : 'tasks'}`
  return d
}

const tasksAt = (d: Dest, waiting: Waiting) => (d === 'inbox' || d === 'lists' ? waiting[d] : 0)

export function Nav({ at, waiting }: { at: Dest | null; waiting: Waiting }) {
  const link = (d: Dest) => (
    <a
      key={d}
      className={d === 'capture' ? 'mid' : undefined}
      href={`#/${d}`}
      aria-current={d === at ? 'page' : undefined}
      aria-label={named(d, waiting)}
    >
      <Place name={d} n={tasksAt(d, waiting)} />
    </a>
  )
  return (
    <nav className="nav" aria-label="Main">
      {PHONE.map(link)}
    </nav>
  )
}

export function Rail({ at, waiting, habits }: { at: Dest | null; waiting: Waiting; habits: string }) {
  return (
    <nav className="rail" aria-label="Main">
      <div className="name">mcos</div>
      {DESTS.map(d => (
        <a
          key={d}
          href={`#/${d}`}
          aria-current={d === at ? 'page' : undefined}
          aria-label={tasksAt(d, waiting) ? named(d, waiting) : undefined}
        >
          <Place name={d} n={tasksAt(d, waiting)} />
          {d}
          {d === 'habits' && <span className="c">{habits}</span>}
        </a>
      ))}
      <RailSync />
      <div className="out">
        <button
          className="ul tap"
          onClick={() => {
            signOut()
            location.reload()
          }}
        >
          sign out
        </button>
      </div>
    </nav>
  )
}
