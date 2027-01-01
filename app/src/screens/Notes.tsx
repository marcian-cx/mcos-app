import '../styles/tasks.css'
import { dispatch, useStore } from '../lib/store.ts'
import { Grow, useSeen } from '../ui/Grow.tsx'
import { Head } from '../ui/Head.tsx'

// One note, free form. Every keystroke is saved on this device; sync sends it. The page is the paper: the note is as long
// as its words, and the head settles over it.
export function Notes() {
  const notes = useStore(s => s.view.notes) ?? ''
  const seen = useSeen()
  return (
    <div className="scroll note-page" style={{ maxHeight: seen }}>
      <Head name="notes" />
      <div className="work">
        <label className="all sheet">
          <Grow
            className="long"
            aria-label="Notes"
            placeholder="anything"
            value={notes}
            onChange={e => dispatch({ type: 'notes', text: e.target.value })}
          />
        </label>
      </div>
    </div>
  )
}
