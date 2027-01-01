import '../styles/tasks.css'
import { shortDate, today } from '../lib/dates.ts'
import { count, inList } from '../lib/derive.ts'
import { accounts, counted } from '../lib/stats.ts'
import { useStore } from '../lib/store.ts'
import { Kept } from '../ui/Enso.tsx'
import { Head } from '../ui/Head.tsx'
import { HowCard, HowLink } from '../ui/How.tsx'
import { Glance, Stats, useMetric } from '../ui/Stats.tsx'
import { LOOSE, TaskGroups, byProject, useSwipe } from '../ui/Tasks.tsx'

// The app opens here: what to do next, all of it or one project at a time, then the day's numbers. The ring holds every next
// task; the ones outside the chosen project are pale.
export function Dashboard({ project, go, desk }: { project: string | null; go: (p: string | null) => void; desk: boolean }) {
  const data = useStore(s => s.view)
  const next = inList(data, 'next')
  const every = byProject(next, data.projects)
  // a project whose last task is done falls back to all of them
  const at = every.some(g => g.name === project) ? project : null
  const shown = at ? every.filter(g => g.name === at) : every
  const first = shown.flatMap(g => g.tasks).find(t => t.today)
  const rest = shown.map(g => ({ ...g, tasks: g.tasks.filter(t => t !== first) })).filter(g => g.tasks.length)
  const n = shown.reduce((sum, g) => sum + g.tasks.length, 0)
  const sort = count(data, 'inbox')

  // Off unless turned on in settings. A project named as an account shows that account's numbers alone.
  const [metric, choose] = useMetric()
  const everyone = data.sources?.on && data.stats && Object.keys(data.stats).length ? accounts(data.stats) : []
  const own = everyone.filter(a => a.name.toLowerCase() === at?.toLowerCase())
  const people = own.length ? own : everyone
  const numbers = people.length > 0 && <Stats accounts={people} day={counted(data.stats!)!} metric={metric} choose={choose} />

  const tabs: (string | null)[] = [null, ...every.map(g => g.name)]
  const swipe = useSwipe(dir => {
    const to = tabs[tabs.indexOf(at) + dir]
    if (to !== undefined) go(to)
  })
  const ring = {
    groups: every.map(g => g.tasks.map(t => t.id)),
    here: first?.id,
    kind: 'next',
    pale: at ? next.filter(t => (t.project ?? LOOSE) !== at).map(t => t.id) : [],
  }
  const switcher = every.length > 1 && (
    <div className="seg l switch projects" role="tablist" aria-label="Project">
      {tabs.map(t => (
        <button
          key={t ?? ''}
          role="tab"
          aria-selected={t === at}
          onClick={e => {
            go(t)
            e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
          }}
        >
          {t ?? 'all'} {t ? every.find(g => g.name === t)!.tasks.length : next.length}
        </button>
      ))}
    </div>
  )

  return (
    <>
      <div className="scroll" {...swipe}>
        <Head
          name="dashboard"
          sub={
            <>
              {shortDate(today())}
              {sort > 0 && (
                <>
                  {' · '}
                  <a className="ul reach" href="#/inbox">
                    {sort} to sort ›
                  </a>
                </>
              )}
            </>
          }
          n={n}
          cap={at ? `next, ${at}` : 'next'}
          short="next"
          under={desk ? switcher : undefined}
          pic={<Kept {...ring} />}
        />
        <div className="work lists dash">
          {numbers && n > 0 && <Glance accounts={people} />}
          {n ? (
            <TaskGroups key={at ?? ''} first={first} groups={rest} projects={data.projects} heads={!at}>
              {numbers}
            </TaskGroups>
          ) : (
            <>
              <p className="entry">nothing left to do.</p>
              {numbers && <div className="col">{numbers}</div>}
            </>
          )}
          <div className="all ends">
            <HowCard />
            <HowLink settings />
          </div>
        </div>
      </div>
      {!desk && switcher}
    </>
  )
}
