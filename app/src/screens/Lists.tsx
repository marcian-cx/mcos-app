import '../styles/tasks.css'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { done } from '../lib/actions.ts'
import { shortDate, today } from '../lib/dates.ts'
import { count, inList, isStale, staleAge, waitingAge, waitingLong } from '../lib/derive.ts'
import type { List, Task } from '../lib/model.ts'
import { useStore } from '../lib/store.ts'
import { OpenTask } from '../ui/OpenTask.tsx'
import { Kept } from '../ui/Enso.tsx'
import { Head } from '../ui/Head.tsx'

type Shown = Exclude<List, 'inbox'>
const SHOWN: Shown[] = ['next', 'waiting', 'someday']
// What an empty list says under its 0.
const EMPTY: Record<Shown, string> = {
  next: 'nothing left to do.',
  waiting: 'nothing is in other hands.',
  someday: 'nothing put off for later.',
}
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

function ListBody({ list, under }: { list: Shown; under?: ReactNode }) {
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

  // The one in hand opens where it stands, among the others.
  const rows = (ts: Task[]) =>
    ts.map(t =>
      t.id === open ? (
        <OpenTask key={t.id} task={t} projects={data.projects} onClose={() => setOpen(null)} />
      ) : (
        <Row key={t.id} task={t} onOpen={() => setOpen(t.id)} />
      ),
    )
  const all = [
    todayTask && (
      <section key="today" className={openTask ? 'group' : 'group hand'}>
        <div className="gh">
          <h2>today</h2>
        </div>
        {rows([todayTask])}
      </section>
    ),
    ...groups.map(g => (
      <section key={g.name} className="group">
        <div className="gh">
          <h2>{g.name}</h2>
          <span>{g.tasks.length}</span>
        </div>
        {rows(g.tasks)}
      </section>
    )),
  ].filter(g => !!g)
  // On a tablet the groups stand in two columns, in order. Which one each is in comes from how many tasks it holds, so
  // opening a task never moves a group across.
  const sizes = [...(todayTask ? [1] : []), ...groups.map(g => g.tasks.length)].map(n => n + 2)
  const sum = (ns: number[]) => ns.reduce((a, n) => a + n, 0)
  const cut = sizes.findIndex((n, i) => sum(sizes.slice(0, i)) + n / 2 >= sum(sizes) / 2)
  const split = Math.max(1, cut)

  const ring = {
    groups: [...(todayTask ? [[todayTask.id]] : []), ...groups.map(g => g.tasks.map(t => t.id))],
    here: todayTask?.id,
    kind: list,
  }
  const last = [...data.reviews].sort().pop()

  return (
    <>
      <Head
        name={list}
        sub={
          <>
            {last && `reviewed ${shortDate(last).replace(/^\w+ /, '')} · `}
            <a className="ul reach" href="#/review">
              review ›
            </a>
          </>
        }
        n={items.length}
        cap={CAPTION[list]}
        short={CAPTION[list]}
        under={under}
        pic={<Kept {...ring} />}
        mini={<Kept {...ring} small />}
      />
      <div className="work lists">
        {items.length ? (
          <>
            <div className="col">{all.slice(0, split)}</div>
            {all.length > split && <div className="col">{all.slice(split)}</div>}
          </>
        ) : (
          <p className="entry all">{EMPTY[list]}</p>
        )}
      </div>
    </>
  )
}

export function Lists({ list, go, desk }: { list: Shown; go: (l: Shown) => void; desk: boolean }) {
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
        <ListBody key={list} list={list} under={desk ? <Switcher list={list} go={go} /> : undefined} />
      </div>
      {!desk && <Switcher list={list} go={go} />}
    </>
  )
}

export type { Shown }
