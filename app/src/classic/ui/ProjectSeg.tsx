import { useState } from 'react'
import { addProject } from '../../lib/actions.ts'

// The projects that aren't archived, then +. Tapping the chosen one clears it.
export function ProjectSeg({
  projects,
  value,
  onChange,
}: {
  projects: string[]
  value: string | null
  onChange: (p: string | null) => void
}) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')

  if (adding) {
    const done = () => {
      const n = name.trim()
      if (n) {
        addProject(n)
        onChange(n)
      }
      setAdding(false)
      setName('')
    }
    return (
      <label className="field newproject">
        <span>new project</span>
        <input
          autoFocus
          value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') done()
            if (e.key === 'Escape') setAdding(false)
          }}
          onBlur={done}
        />
      </label>
    )
  }

  return (
    <div className="seg many plus" role="group" aria-label="Project">
      {projects.map(p => (
        <button key={p} aria-pressed={p === value} onClick={() => onChange(p === value ? null : p)}>
          {p}
        </button>
      ))}
      <button aria-label="New project" onClick={() => setAdding(true)}>
        +
      </button>
    </div>
  )
}
