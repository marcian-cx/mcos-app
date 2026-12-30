import { useState } from 'react'

// The tutorial lives at /how/. Opening it marks it seen; so does "not now".
const KEY = 'mcos.how'

export function HowLink() {
  return (
    <span style={{ display: 'flex', gap: 'var(--space-2)' }}>
      <a className="tap" href="/how/">
        <span className="box">how it works</span>
      </a>
      <a className="tap" href="#/settings">
        <span className="box">settings</span>
      </a>
    </span>
  )
}

// Offered once per device, on capture, until watched or waved off.
export function HowCard() {
  const [seen, setSeen] = useState(() => localStorage.getItem(KEY) === 'seen')
  if (seen) return null
  return (
    <section className="card how">
      <div className="sh">
        <span>new here?</span>
      </div>
      <p className="entry">how mcos works</p>
      <p className="m">a two-minute walkthrough</p>
      <div className="actions">
        <a className="pb" href="/how/">
          watch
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
