import { useState } from 'react'

// The tutorial lives at /how/. Opening it marks it seen; so does "not now".
const KEY = 'mcos.how'

/** `settings`: with the way there beside it, for phones; a wide screen has it on the rail. */
export function HowLink({ settings = false }: { settings?: boolean }) {
  return (
    <span className="ways">
      <a className="ul reach" href="/how/">
        how it works
      </a>
      {settings && (
        <a className="ul reach out" href="#/settings">
          settings
        </a>
      )}
    </span>
  )
}

// Offered once per device, on the dashboard, until watched or waved off.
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
