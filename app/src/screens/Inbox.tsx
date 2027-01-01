import '../styles/tasks.css'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { inList } from '../lib/derive.ts'
import { useStore } from '../lib/store.ts'
import { Loose } from '../ui/Enso.tsx'
import { Head } from '../ui/Head.tsx'
import { OpenTask } from '../ui/OpenTask.tsx'

// The first of the lists: what was caught and has no place yet, the oldest in hand.
export function Inbox({ sub, under }: { sub?: ReactNode; under?: ReactNode }) {
  const data = useStore(s => s.view)
  const items = inList(data, 'inbox').sort((a, b) => a.added.localeCompare(b.added))
  const [chosen, setChosen] = useState<string | null>(null)
  const open = items.find(t => t.id === chosen) ?? items[0]
  const rest = items.filter(t => t !== open)

  // What was picked from far down the list comes into view.
  const work = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (chosen) work.current?.querySelector('.hand')?.scrollIntoView({ block: 'nearest' })
  }, [chosen])

  return (
    <>
      <Head
        name="inbox"
        sub={sub}
        under={under}
        n={items.length}
        cap="to sort"
        short="to sort"
        pic={<Loose id={open?.id} n={items.length} />}
      />
      <div className="work inbox" ref={work}>
        {open ? <OpenTask task={open} projects={data.projects} /> : <p className="entry all">everything you caught has a place.</p>}
        {rest.length > 0 && (
          <section className="group">
            <div className="gh">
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
    </>
  )
}
