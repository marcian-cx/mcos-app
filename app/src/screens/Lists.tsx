import { type ReactNode, useEffect, useRef, useState } from 'react'
import { done } from '../lib/actions.ts'
import { today } from '../lib/dates.ts'
import { count, inList, isStale, staleAge, waitingAge, waitingLong } from '../lib/derive.ts'
import type { List, Task } from '../lib/model.ts'
import { useStore } from '../lib/store.ts'
import { OpenTask } from '../ui/OpenTask.tsx'
import { Nothing } from '../ui/Enso.tsx'

type Shown = Exclude<List, 'inbox'>
const SHOWN: Shown[] = ['next', 'waiting', 'someday']
const CAPTION: Record<Shown, string> = { next: 'to do', waiting: 'waiting', someday: 'maybe' }

// Checked off, then gone. The row stays a moment to show the check being drawn; leaving sooner finishes it at
// once, and finishing twice does nothing.
function useDone(id: string) {
  const [struck, setStruck] = useState(false)
  useEffect(() => {
    if (!struck) return
    const finish = () => done(id)
    const t = setTimeout(finish, 200)
    addEventListener('pagehide', finish)
    return () => {
      clearTimeout(t)
      removeEventListener('pagehide', finish)
      finish()
    }
  }, [struck, id])
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  return [struck, () => (still ? done(id) : setStruck(true))] as const
}

function Row({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const day = today()
  const stale = isStale(task, day)
  const [struck, strike] = useDone(task.id)
  return (
    <div className={`line${stale ? ' stale' : ''}`}>
      <button className="tick" aria-pressed={struck} aria-label={`Done: ${task.text}`} onClick={strike}>
        <i />
      </button>
      <button className="tx" onClick={onOpen}>
        {task.text}
      </button>
      {task.list === 'waiting' && <span className={`meta${waitingLong(task, day) ? ' ink' : ''}`}>{waitingAge(task, day)}</span>}
      {stale && <span className="meta">{staleAge(task, day)}</span>}
    </div>
  )
}

function Switcher({ list, go }: { list: Shown; go: (l: Shown) => void }) {
  const data = useStore(s => s.view)
  return (
    <div className="seg l switch" role="tablist" aria-label="List">
      {SHOWN.map(l => (
        <button key={l} role="tab" aria-selected={l === list} onClick={() => go(l)}>
          {l} {count(data, l)}
        </button>
      ))}
    </div>
  )
}

function ListBody({ list }: { list: Shown }) {
  const data = useStore(s => s.view)
  const [open, setOpen] = useState<string | null>(null)
  const items = inList(data, list)
  const todayTask = list === 'next' ? items.find(t => t.today) : undefined
  const rest = items.filter(t => t !== todayTask)
  const openTask = items.find(t => t.id === open) ?? null

  const order = [...data.projects, ...new Set(rest.flatMap(t => (t.project && !data.projects.includes(t.project) ? [t.project] : [])))]
  const groups: { name: string; tasks: Task[] }[] = order
    .map(name => ({ name, tasks: rest.filter(t => t.project === name) }))
    .filter(g => g.tasks.length)
  const loose = rest.filter(t => !t.project)
  if (loose.length) groups.push({ name: 'no project', tasks: loose })

  const cards: ReactNode[] = []
  if (todayTask) {
    cards.push(
      todayTask.id === open ? (
        <OpenTask key="today" task={todayTask} projects={data.projects} onClose={() => setOpen(null)} />
      ) : (
        <section key="today" className={openTask ? 'card' : 'card now'}>
          <div className="sh in">
            <h2>today</h2>
          </div>
          <Row task={todayTask} onOpen={() => setOpen(todayTask.id)} />
        </section>
      ),
    )
  }
  for (const g of groups) {
    const i = g.tasks.findIndex(t => t.id === open)
    const before = i === -1 ? g.tasks : g.tasks.slice(0, i)
    const after = i === -1 ? [] : g.tasks.slice(i + 1)
    const rows = (ts: Task[]) => ts.map(t => <Row key={t.id} task={t} onOpen={() => setOpen(t.id)} />)
    const headRow = (
      <div className="sh in">
        <h2>{g.name}</h2>
        <span>{g.tasks.length}</span>
      </div>
    )
    if (before.length || i === 0) {
      cards.push(
        <section key={g.name} className="card">
          {headRow}
          {rows(before)}
        </section>,
      )
    }
    if (i !== -1) {
      cards.push(<OpenTask key={open} task={g.tasks[i]} projects={data.projects} onClose={() => setOpen(null)} />)
      if (after.length)
        cards.push(
          <section key={`${g.name}-after`} className="card" aria-label={g.name}>
            {rows(after)}
          </section>,
        )
    }
  }

  return (
    <>
      <div className="head">
        <div className="top">
          <h1 className="m">{list}</h1>
          <a className="tap" href="#/review">
            <span className="box">review ›</span>
          </a>
        </div>
        <div className="num">
          <span className="big">{items.length}</span>
          <span className="m">{CAPTION[list]}</span>
        </div>
      </div>
      <div className="stack">{cards}</div>
      {!items.length && <Nothing>{`nothing ${list === 'next' ? 'to do' : list === 'waiting' ? 'to wait for' : 'for someday'}`}</Nothing>}
    </>
  )
}

export function Lists({ list, go }: { list: Shown; go: (l: Shown) => void }) {
  const start = useRef<{ x: number; y: number } | null>(null)
  const swipe = (dir: number) => {
    const i = SHOWN.indexOf(list) + dir
    if (i >= 0 && i < SHOWN.length) go(SHOWN[i])
  }
  return (
    <>
      <div
        className="scroll"
        onTouchStart={e => (start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={e => {
          const s = start.current
          if (!s) return
          const dx = e.changedTouches[0].clientX - s.x
          const dy = e.changedTouches[0].clientY - s.y
          if (Math.abs(dx) > 60 && Math.abs(dy) < 40) swipe(dx < 0 ? 1 : -1)
          start.current = null
        }}
      >
        <ListBody list={list} />
      </div>
      <Switcher list={list} go={go} />
    </>
  )
}

export type { Shown }
