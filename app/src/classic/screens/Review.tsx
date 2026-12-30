import { useEffect, useState } from 'react'
import { addNext, archiveProject, finishReview, keep, move, remove } from '../../lib/actions.ts'
import { shortDate, today } from '../../lib/dates.ts'
import { count, forReview, inList, projectsWithoutNext, untouched } from '../../lib/derive.ts'
import type { List } from '../../lib/model.ts'
import { current, useStore } from '../../lib/store.ts'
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

  let body
  if (step === 0) {
    const items = inList(data, 'inbox').sort((a, b) => a.added.localeCompare(b.added))
    if (items.length === 0) {
      body = null
    } else {
      body = (
        <>
          <p className="m" style={{ margin: '0 0 0 16px' }}>
            inbox · {inboxStart - items.length + 1} of {Math.max(inboxStart, items.length)}
          </p>
          <OpenTask task={items[0]} projects={data.projects} />
        </>
      )
    }
  } else if (step === 1 || step === 2) {
    const t = data.tasks.find(x => x.id === queue[i])
    if (!t) {
      body = null
    } else {
      body = (
        <div className="card now">
          <div className="sh">
            <span>
              {STEPS[step]} · {i + 1} of {queue.length}
            </span>
          </div>
          <p className="entry">{t.text}</p>
          <p className="m" style={{ margin: 0 }}>
            {[t.project, untouched(t, day)].filter(Boolean).join(' · ')}
          </p>
          <div className="actions vote">
            <button className="pb" onClick={() => (keep(t.id), advance())}>
              keep
            </button>
            <div className="pair">
              <button className="box l tap" onClick={() => (move(t.id, 'next', t.project), advance())}>
                move to next
              </button>
              <button className="box l tap" onClick={() => (remove(t.id, 'dropped'), advance())}>
                drop
              </button>
            </div>
          </div>
        </div>
      )
    }
  } else if (step === 3) {
    const p = queue[i]
    const add = () => {
      if (!nextStep.trim()) return
      addNext(nextStep, p)
      advance()
    }
    body = (
      <div className="card now">
        <div className="sh">
          <span>
            projects · {i + 1} of {queue.length}
          </span>
        </div>
        <p className="entry">{p}</p>
        <p className="m" style={{ margin: 0 }}>
          nothing in next
        </p>
        <label className="field">
          <span>add a next step</span>
          <input
            key={p}
            value={nextStep}
            onChange={e => setNextStep(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && add()}
          />
        </label>
        <div className="actions vote">
          <button className="pb" onClick={nextStep.trim() ? add : advance}>
            {nextStep.trim() ? 'add' : 'keep'}
          </button>
          <div className="pair">
            <button className="box l tap" onClick={() => (archiveProject(p), advance())}>
              archive
            </button>
          </div>
        </div>
      </div>
    )
  } else {
    body = (
      <div className="empty">
        <p>reviewed</p>
        <p className="m">{shortDate(day)}</p>
      </div>
    )
  }

  return (
    <div className="scroll review">
      <div className="head">
        <div className="top">
          <a className="tap" href="#/lists">
            <span className="box">‹ lists</span>
          </a>
          <span className="m">weekly review</span>
        </div>
        <div className="steps">
          <div className="bar" role="img" aria-label={`step ${Math.min(step + 1, 4)} of 4`}>
            {STEPS.map((s, n) => (
              <i key={s} className={n < step ? 'on' : ''} />
            ))}
          </div>
          <div className="words m" aria-hidden="true">
            {STEPS.map(s => (
              <span key={s}>{s}</span>
            ))}
          </div>
        </div>
      </div>
      <div className="stack">{body}</div>
      {step === 4 && (
        <div className="stack">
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
      )}
    </div>
  )
}
