import '../styles/tasks.css'
import type { ReactNode } from 'react'
import { shortDate } from '../lib/dates.ts'
import { count, inList } from '../lib/derive.ts'
import type { List } from '../lib/model.ts'
import { useStore } from '../lib/store.ts'
import { Kept } from '../ui/Enso.tsx'
import { Head } from '../ui/Head.tsx'
import { TaskGroups, byProject, useSwipe } from '../ui/Tasks.tsx'
import { Inbox } from './Inbox.tsx'

// What is in next is on the dashboard; these are the other three.
export type Shown = Exclude<List, 'next'>
const SHOWN: Shown[] = ['inbox', 'waiting', 'someday']
// What an empty list says under its 0.
const EMPTY = { waiting: 'nothing is in other hands.', someday: 'nothing put off for later.' }
const CAPTION = { waiting: 'waiting', someday: 'maybe' }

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

function Reviewed() {
  const last = useStore(s => [...s.view.reviews].sort().pop())
  return (
    <>
      {last && `reviewed ${shortDate(last).replace(/^\w+ /, '')} · `}
      <a className="ul reach" href="#/review">
        review ›
      </a>
    </>
  )
}

function ListBody({ list, under }: { list: 'waiting' | 'someday'; under?: ReactNode }) {
  const data = useStore(s => s.view)
  const items = inList(data, list)
  const groups = byProject(items, data.projects)
  const ring = { groups: groups.map(g => g.tasks.map(t => t.id)), kind: list }
  return (
    <>
      <Head
        name={list}
        sub={<Reviewed />}
        n={items.length}
        cap={CAPTION[list]}
        short={CAPTION[list]}
        under={under}
        pic={<Kept {...ring} />}
      />
      <div className="work lists">
        {items.length ? <TaskGroups groups={groups} projects={data.projects} /> : <p className="entry all">{EMPTY[list]}</p>}
      </div>
    </>
  )
}

export function Lists({ list, go, desk }: { list: Shown; go: (l: Shown) => void; desk: boolean }) {
  const swipe = useSwipe(dir => {
    const to = SHOWN[SHOWN.indexOf(list) + dir]
    if (to) go(to)
  })
  const under = desk ? <Switcher list={list} go={go} /> : undefined
  return (
    <>
      <div className="scroll" key={list} {...swipe}>
        {list === 'inbox' ? <Inbox sub={<Reviewed />} under={under} /> : <ListBody list={list} under={under} />}
      </div>
      {!desk && <Switcher list={list} go={go} />}
    </>
  )
}
