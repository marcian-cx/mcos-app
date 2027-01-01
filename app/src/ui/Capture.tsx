import '../styles/capture.css'
import { useEffect, useRef, useState } from 'react'
import { capture } from '../lib/actions.ts'
import { count } from '../lib/derive.ts'
import { useStore } from '../lib/store.ts'
import { Loose } from './Enso.tsx'
import { Grow } from './Grow.tsx'

// Capture lies over whatever page you are on. It is always there, closed, so the tap that opens it also puts the cursor in the
// field: a phone only raises its keyboard for a tap.
let box: HTMLDialogElement | null = null
export function openCapture() {
  if (!box || box.open) return
  box.showModal()
  box.querySelector('textarea')?.focus()
}

/** How much of the window the on-screen keyboard covers, where it lies over the page. */
function useLift(): number {
  const [lift, setLift] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const f = () => setLift(vv.scale === 1 ? Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) : 0)
    vv.addEventListener('resize', f)
    vv.addEventListener('scroll', f)
    return () => {
      vv.removeEventListener('resize', f)
      vv.removeEventListener('scroll', f)
    }
  }, [])
  return lift
}

export function Capture() {
  const [text, setText] = useState('') // kept when it is closed unsaved, so a slip loses nothing
  const [landed, setLanded] = useState<string>()
  const inbox = useStore(s => count(s.view, 'inbox'))
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined)
  const lift = useLift()

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'c' || e.metaKey || e.ctrlKey || e.altKey || e.repeat || document.querySelector('dialog[open]')) return
      if ((e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')) return
      e.preventDefault()
      openCapture()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  // It lands in the ring, and the sheet goes: back to where you were, with an undo at the foot of the page.
  const add = () => {
    const t = capture(text)
    if (!t) return box?.querySelector('textarea')?.focus()
    setText('')
    setLanded(t.id)
    clearTimeout(leaving.current)
    leaving.current = setTimeout(() => box?.close(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450)
  }

  return (
    <dialog
      className="capture"
      aria-label="Capture"
      ref={el => {
        box = el
      }}
      style={{ '--lift': `${lift}px` } as React.CSSProperties}
      onClick={e => e.target === e.currentTarget && e.currentTarget.close()}
      onClose={() => setLanded(undefined)}
    >
      <form
        onSubmit={e => {
          e.preventDefault()
          add()
        }}
      >
        <label className="sheet">
          <span className="sr">What to remember</span>
          <Grow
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
        <div className="into">
          <Loose n={inbox} id={landed} />
          <span className="m" role="status">
            {landed ? 'in the inbox' : 'to the inbox'}
          </span>
          <button type="submit" className="pb">
            add
          </button>
        </div>
      </form>
    </dialog>
  )
}
