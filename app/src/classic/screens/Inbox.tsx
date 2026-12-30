import { useState } from 'react'
import { inList } from '../../lib/derive.ts'
import { useStore } from '../../lib/store.ts'
import { OpenTask } from '../ui/OpenTask.tsx'

export function InboxBody({ head = true }: { head?: boolean }) {
  const data = useStore(s => s.view)
  const items = inList(data, 'inbox').sort((a, b) => a.added.localeCompare(b.added))
  const [chosen, setChosen] = useState<string | null>(null)
  const open = items.find(t => t.id === chosen) ?? items[0]
  const rest = items.filter(t => t !== open)

  return (
    <>
      {head && (
        <div className="head">
          <h1 className="m">inbox</h1>
          <div className="num">
            <span className="big">{items.length}</span>
            <span className="m">to sort</span>
          </div>
        </div>
      )}
      {items.length === 0 ? (
        <div className="empty">
          <p>nothing to sort</p>
          <p className="m">everything you caught has a place.</p>
        </div>
      ) : (
        <div className="stack">
          {open && <OpenTask task={open} projects={data.projects} />}
          {rest.length > 0 && (
            <section className="card">
              <div className="sh">
                <h2>unsorted</h2>
                <span>{rest.length}</span>
              </div>
              {rest.map(t => (
                <button key={t.id} className="rowbtn" onClick={() => setChosen(t.id)}>
                  {t.text}
                </button>
              ))}
            </section>
          )}
        </div>
      )}
    </>
  )
}

export function Inbox() {
  return (
    <div className="scroll">
      <InboxBody />
    </div>
  )
}
