import { useState } from 'react'
import { leave } from '../lib/github.ts'

// The tutorial lives at /how/. Opening it marks it seen; so does "not now".
const KEY = 'mcos.how'

/** `out`: with the way out beside it, for phones; a wide screen has it on the rail. */
export function HowLink({ out = false }: { out?: boolean }) {
  return (
    <span className="ways">
      <a className="ul reach" href="/how/">
        how it works
      </a>
      {out && (
        <button className="ul reach out" onClick={leave}>
          sign out
        </button>
      )}
    </span>
  )
}

// Offered once per device, on capture, until watched or waved off.
export function HowCard() {
  const [seen, setSeen] = useState(() => localStorage.getItem(KEY) === 'seen')
  if (seen) return null
  return (
    <section className="offer" aria-label="how mcos works">
      <p className="m">new here? a two-minute tour.</p>
      <div className="does">
        <a className="tap" href="/how/">
          <span className="box">watch ›</span>
        </a>
        <button
          className="ul tap"
          onClick={() => {
            localStorage.setItem(KEY, 'seen')
            setSeen(true)
          }}
        >
          not now
        </button>
      </div>
    </section>
  )
}
