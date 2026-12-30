import { HowCard, HowLink } from '../ui/How.tsx'
import { useEffect, useRef, useState } from 'react'
import { capture, uncapture } from '../lib/actions.ts'
import type { Task } from '../lib/model.ts'
import { Logo } from '../ui/Enso.tsx'

// The page opens here, cursor in the field. Nothing at the top on purpose.
export function Capture() {
  const [text, setText] = useState('')
  const [last, setLast] = useState<Task | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    field.current?.focus()
  }, [])

  const add = () => {
    const t = capture(text)
    setText('')
    if (t) setLast(t)
    field.current?.focus()
  }

  const form = (
    <form
      className="card now capture write"
      onSubmit={e => {
        e.preventDefault()
        add()
      }}
    >
      <label style={{ flex: 1, minWidth: 0 }}>
        <span className="sr">What to remember</span>
        <textarea
          ref={field}
          rows={3}
          placeholder="write it down"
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
  )

  return (
    <>
      <div className="head">
        <div className="top">
          <h1 className="m">
            <Logo />
            capture
          </h1>
          <HowLink out />
        </div>
      </div>
      <HowCard />
      <div className="fill" />
      {last && (
        <div className="card added">
          <div className="sh">
            <span>added</span>
            <button
              className="tap"
              onClick={() => {
                uncapture(last)
                setLast(null)
                field.current?.focus()
              }}
            >
              <span className="box">undo</span>
            </button>
          </div>
          <div>{last.text}</div>
        </div>
      )}
      {form}
    </>
  )
}
