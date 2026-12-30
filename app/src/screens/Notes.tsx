import { dispatch, useStore } from '../lib/store.ts'

// One note, free form. Every keystroke is saved on this device; sync sends it.
export function Notes() {
  const notes = useStore(s => s.view.notes) ?? ''
  return (
    <>
      <div className="head">
        <div className="top">
          <h1 className="m">notes</h1>
        </div>
      </div>
      <textarea
        className="notes"
        aria-label="Notes"
        placeholder="anything"
        value={notes}
        onChange={e => dispatch({ type: 'notes', text: e.target.value })}
      />
    </>
  )
}
