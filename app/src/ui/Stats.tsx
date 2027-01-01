import { useState } from 'react'
import { shortDate, today } from '../lib/dates.ts'
import { type Account, type Stat, isRate, plus, say, total } from '../lib/stats.ts'

// Thirty counts as one thin even line, from the lowest to the highest.
function Trail({ stat }: { stat: Stat }) {
  const t = stat.trail
  const low = Math.min(...t)
  const span = Math.max(...t) - low || 1
  if (t.length < 2) return <span className="trail" />
  const at = (n: number, i: number) => `${((i / (t.length - 1)) * 96 + 2).toFixed(1)},${(18 - ((n - low) / span) * 14).toFixed(1)}`
  return (
    <svg className="trail" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={t.map(at).join(' ')} />
    </svg>
  )
}

const Line = ({ stat, metric }: { stat: Stat; metric: string }) => (
  <div className="stat">
    <span>{stat.name}</span>
    <Trail stat={stat} />
    <span className="m">{stat.change ? plus(stat.change) : ''}</span>
    <span className="v">{say(stat.now, metric)}</span>
  </div>
)

// what is counted over the last 30 days, not in all
const WINDOW = ['views', 'likes', 'comments', 'shares', 'saves', 'posts', 'reposts', 'quotes', 'reach', 'clicks']

/** The daily numbers, an account at a time: one thing counted, place by place, and the words to choose what. */
export function Stats({ accounts, day, metric, choose }: { accounts: Account[]; day: string; metric: string; choose: (m: string) => void }) {
  return (
    <>
      {accounts.map(a => {
        const at = a.metrics.includes(metric) ? metric : a.metrics[0]
        const sum = at && !isRate(at) ? total(a.by[at]) : null
        return (
          <section key={a.name} className="group stats" id={`stats-${a.name}`} aria-label={`${a.name}, daily numbers`}>
            <div className="gh">
              <h2>{a.name || 'stats'}</h2>
              <span>{day === today() ? '' : shortDate(day)}</span>
            </div>
            {at && (
              <>
                {sum && (
                  <div className="sum">
                    <b>{say(sum.now)}</b>
                    <span className="m">
                      {[WINDOW.includes(at) && 'in 30 days', sum.change && `${plus(sum.change)} in a week`].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                )}
                {a.metrics.length > 1 && (
                  <div className="seg metrics" role="tablist" aria-label="What is counted">
                    {a.metrics.map(m => (
                      <button key={m} role="tab" aria-selected={m === at} onClick={() => choose(m)}>
                        {m}
                      </button>
                    ))}
                  </div>
                )}
                {a.by[at].map(s => (
                  <Line key={s.name} stat={s} metric={at} />
                ))}
              </>
            )}
            {a.apart.map(p => (
              <div key={p.name} className="apart">
                <h3>{p.name}</h3>
                {p.stats.map(s => (
                  <Line key={s.name} stat={s} metric={s.name} />
                ))}
              </div>
            ))}
          </section>
        )
      })}
    </>
  )
}

const KEY = 'mcos.metric'
/** What was last looked at, on this device. */
export function useMetric(): [string, (m: string) => void] {
  const [m, set] = useState(() => localStorage.getItem(KEY) ?? 'followers')
  return [m, v => (localStorage.setItem(KEY, v), set(v))]
}

/** On a phone the numbers stand below the tasks, so one line above them says how the day stands, and goes there. */
export function Glance({ accounts }: { accounts: Account[] }) {
  return (
    <button className="glance" onClick={() => document.getElementById(`stats-${accounts[0].name}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
      {accounts.map(a => {
        const list = a.metrics.length ? a.by[a.metrics[0]] : a.apart[0].stats.slice(0, 1)
        const t = total(list)
        return (
          <span key={a.name}>
            {a.name} <b>{say(t.now)}</b> {t.change ? <span className="m">{plus(t.change)}</span> : null}
          </span>
        )
      })}
    </button>
  )
}
