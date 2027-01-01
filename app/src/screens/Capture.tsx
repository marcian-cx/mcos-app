import '../styles/tasks.css'
import { useEffect, useRef, useState } from 'react'
import { capture, uncapture } from '../lib/actions.ts'
import { count } from '../lib/derive.ts'
import type { Task } from '../lib/model.ts'
import { useStore } from '../lib/store.ts'
import { Loose } from '../ui/Enso.tsx'
import { Grow, useSeen } from '../ui/Grow.tsx'
import { HowCard, HowLink } from '../ui/How.tsx'

// The page opens here, cursor in the field. The ring is the inbox: what is added lands in it, and nothing else moves.
export function Capture() {
  const [text, setText] = useState('')
  const [last, setLast] = useState<Task | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const inbox = useStore(s => count(s.view, 'inbox'))
  const seen = useSeen()

  useEffect(() => {
    field.current?.focus()
  }, [])

  const add = () => {
    const t = capture(text)
    setText('')
    if (t) setLast(t)
    field.current?.focus()
  }

  return (
    <div className="writing" style={{ maxHeight: seen }}>
      <div className="paper">
        <header className="top">
          <h1>capture</h1>
          <HowLink out />
          <Loose n={inbox} id={last?.id} />
        </header>
        <form
          onSubmit={e => {
            e.preventDefault()
            add()
          }}
        >
          <label className="sheet">
            <span className="sr">What to remember</span>
            <Grow
              ref={field}
              placeholder="write it down"
              enterKeyHint="done"
              value={text}
              onChange={e => setText(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  add()
                }
              }}
            />
          </label>
          <button type="submit" className="pb">
            add
          </button>
        </form>
        {last ? (
          <div className="added" role="status">
            <p className="m">
              added
              <button
                className="ul reach"
                onClick={() => {
                  uncapture(last)
                  setLast(null)
                  field.current?.focus()
                }}
              >
                undo
              </button>
            </p>
            <p className="what">{last.text}</p>
          </div>
        ) : (
          <HowCard />
        )}
      </div>
    </div>
  )
}
