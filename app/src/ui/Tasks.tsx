import '../styles/tasks.css'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { done } from '../lib/actions.ts'
import { today } from '../lib/dates.ts'
import { isStale, staleAge, waitingAge, waitingLong } from '../lib/derive.ts'
import type { Task } from '../lib/model.ts'
import { OpenTask } from './OpenTask.tsx'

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

/** Tasks by project, in the projects' order, then the ones without one. */
export function byProject(tasks: Task[], projects: string[]): { name: string; tasks: Task[] }[] {
  const order = [...projects, ...new Set(tasks.flatMap(t => (t.project && !projects.includes(t.project) ? [t.project] : [])))]
  const groups = order.map(name => ({ name, tasks: tasks.filter(t => t.project === name) })).filter(g => g.tasks.length)
  const loose = tasks.filter(t => !t.project)
  return loose.length ? [...groups, { name: LOOSE, tasks: loose }] : groups
}
export const LOOSE = 'no project'

/** Groups of tasks. The one in hand opens where it stands, among the others. `first`: today's one thing, above the rest. */
export function TaskGroups({ first, groups, projects, heads = true, children }: { first?: Task; groups: { name: string; tasks: Task[] }[]; projects: string[]; heads?: boolean; children?: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null)
  const held = [first, ...groups.flatMap(g => g.tasks)].some(t => t?.id === open)
  const rows = (ts: Task[]) =>
    ts.map(t =>
      t.id === open ? (
        <OpenTask key={t.id} task={t} projects={projects} onClose={() => setOpen(null)} />
      ) : (
        <Row key={t.id} task={t} onOpen={() => setOpen(t.id)} />
      ),
    )
  const all = [
    first && (
      <section key="today" className={held ? 'group' : 'group hand'}>
        <div className="gh">
          <h2>today</h2>
        </div>
        {rows([first])}
      </section>
    ),
    ...groups.map(g => (
      <section key={g.name} className="group">
        {heads && (
          <div className="gh">
            <h2>{g.name}</h2>
            <span>{g.tasks.length}</span>
          </div>
        )}
        {rows(g.tasks)}
      </section>
    )),
  ].filter(g => !!g)
  // On a tablet the groups stand in two columns, in order. Which one each is in comes from how many tasks it holds, so
  // opening a task never moves a group across. What else the page has stands in the second.
  const sizes = [...(first ? [1] : []), ...groups.map(g => g.tasks.length)].map(n => n + 2)
  const sum = (ns: number[]) => ns.reduce((a, n) => a + n, 0)
  const cut = sizes.findIndex((n, i) => sum(sizes.slice(0, i)) + n / 2 >= sum(sizes) / 2)
  const split = children ? all.length : Math.max(1, cut)
  return (
    <>
      <div className="col">{all.slice(0, split)}</div>
      {(all.length > split || children) && (
        <div className="col">
          {all.slice(split)}
          {children}
        </div>
      )}
    </>
  )
}

/** A swipe left or right over a page goes to the next or the last of its views. */
export function useSwipe(go: (dir: 1 | -1) => void) {
  const start = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: (e: React.TouchEvent) => (start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }),
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current
      start.current = null
      if (!s) return
      const dx = e.changedTouches[0].clientX - s.x
      const dy = e.changedTouches[0].clientY - s.y
      if (Math.abs(dx) > 60 && Math.abs(dy) < 40) go(dx < 0 ? 1 : -1)
    },
  }
}
