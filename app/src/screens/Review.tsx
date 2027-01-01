import '../styles/habits.css'
import { type ReactNode, useEffect, useState } from 'react'
import { addNext, archiveProject, finishReview, keep, move, remove } from '../lib/actions.ts'
import { shortDate, today } from '../lib/dates.ts'
import { count, forReview, inList, projectsWithoutNext, untouched } from '../lib/derive.ts'
import type { List } from '../lib/model.ts'
import { current, useStore } from '../lib/store.ts'
import { Day as Enso } from '../ui/Enso.tsx'
import { OpenTask } from '../ui/OpenTask.tsx'

const STEPS = ['inbox', 'waiting', 'someday', 'projects'] as const

// Weekly review: each old item earns its place again, one at a time.
export function Review({ exit }: { exit: () => void }) {
  const data = useStore(s => s.view)
  const day = today()
  const [step, setStep] = useState(0)
  const [queue, setQueue] = useState<string[]>([])
  const [i, setI] = useState(0)
  const [inboxStart] = useState(() => count(current(), 'inbox'))
  const [nextStep, setNextStep] = useState('')

  // Start a step: snapshot its items; skip it if it has none.
  const begin = (s: number) => {
    const d = current()
    let q: string[] = []
    if (s === 1 || s === 2) q = forReview(inList(d, STEPS[s] as List), day).map(t => t.id)
    if (s === 3) q = projectsWithoutNext(d)
    if (s < 4 && s > 0 && q.length === 0) return begin(s + 1)
    setStep(s)
    setQueue(q)
    setI(0)
    setNextStep('')
  }
  const advance = () => (i + 1 < queue.length ? setI(i + 1) : begin(step + 1))

  const inboxEmpty = step === 0 && count(data, 'inbox') === 0
  const gone = (step === 1 || step === 2) && !data.tasks.some(x => x.id === queue[i])
  useEffect(() => {
    if (inboxEmpty) begin(1)
    else if (gone) advance()
  })

  const inbox = inList(data, 'inbox').sort((a, b) => a.added.localeCompare(b.added))
  const task = data.tasks.find(x => x.id === queue[i])
  // where this step has got to: the ring fills as its items are done
  const all = step === 0 ? Math.max(inboxStart, inbox.length) : queue.length
  const past = step === 0 ? inboxStart - inbox.length : i

  let body: ReactNode = null
  if (step === 0) {
    if (inbox.length) body = <OpenTask task={inbox[0]} projects={data.projects} />
  } else if (step === 1 || step === 2) {
    if (task)
      body = (
        <>
          <h2>{task.text}</h2>
          <p>{[task.project, untouched(task, day)].filter(Boolean).join(' · ')}</p>
          <div className="votes">
            <button className="pb" onClick={() => (keep(task.id), advance())}>
              keep
            </button>
            <button className="box l" onClick={() => (move(task.id, 'next', task.project), advance())}>
              move to next
            </button>
            <button className="box l" onClick={() => (remove(task.id, 'dropped'), advance())}>
              drop
            </button>
          </div>
        </>
      )
  } else if (step === 3) {
    const p = queue[i]
    const add = () => {
      if (!nextStep.trim()) return
      addNext(nextStep, p)
      advance()
    }
    body = (
      <>
        <h2>{p}</h2>
        <p>nothing in next</p>
        <label className="field">
          <span>add a next step</span>
          <input
            key={p}
            value={nextStep}
            onChange={e => setNextStep(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && add()}
          />
        </label>
        <div className="votes">
          <button className="pb" onClick={nextStep.trim() ? add : advance}>
            {nextStep.trim() ? 'add' : 'keep'}
          </button>
          <button className="box l" onClick={() => (archiveProject(p), advance())}>
            archive
          </button>
        </div>
      </>
    )
  } else {
    body = (
      <>
        <h2>reviewed</h2>
        <p>{shortDate(day)}</p>
        <div className="votes">
          <button
            className="pb"
            onClick={() => {
              finishReview()
              exit()
            }}
          >
            done
          </button>
        </div>
      </>
    )
  }

  return (
    <div className="scroll review">
      <header className="way">
        <a href="#/lists">‹ lists</a>
        <h1>weekly review</h1>
        <div className="four">
          <div className="bar" role="img" aria-label={`step ${Math.min(step + 1, 4)} of 4`}>
            {STEPS.map((s, n) => (
              <i key={s} className={n < step ? 'on' : ''} />
            ))}
          </div>
          <div className="words" aria-hidden="true">
            {STEPS.map((s, n) => (
              <span key={s} className={n === step ? 'here' : ''}>
                {s}
              </span>
            ))}
          </div>
        </div>
      </header>
      {body && (
        <div className="stage">
          {step < 4 ? (
            <div className="count">
              <Enso key={step} total={all} done={past} w={100} />
              <b>{past + 1}</b>
              <span>of {all}</span>
            </div>
          ) : (
            <div className="count painted" aria-hidden="true" />
          )}
          <div className={step > 0 && step < 4 ? 'say hand' : 'say'} key={`${step}-${i}`}>
            {body}
          </div>
        </div>
      )}
    </div>
  )
}
