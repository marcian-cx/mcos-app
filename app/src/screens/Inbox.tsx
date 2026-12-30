import { useState } from 'react'
import { inList } from '../lib/derive.ts'
import { useStore } from '../lib/store.ts'
import { OpenTask } from '../ui/OpenTask.tsx'
import { Caught } from '../ui/Enso.tsx'

export function Inbox() {
  const data = useStore(s => s.view)
  const items = inList(data, 'inbox').sort((a, b) => a.added.localeCompare(b.added))
  const [chosen, setChosen] = useState<string | null>(null)
  const open = items.find(t => t.id === chosen) ?? items[0]
  const rest = items.filter(t => t !== open)

  return (
    <div className="scroll">
      <div className="head pic">
        <div className="top">
          <h1 className="m">inbox</h1>
        </div>
        <div className="num">
          <span className="big">{items.length}</span>
          <span className="m">to sort</span>
        </div>
        <Caught id={open?.id} n={items.length} />
      </div>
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
    </div>
  )
}
