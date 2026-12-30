import { useEffect, useState } from 'react'
import { done, edit, makeToday, move, remove, setProject } from '../../lib/actions.ts'
import type { List, Task } from '../../lib/model.ts'
import { ProjectSeg } from './ProjectSeg.tsx'

const OTHERS: Record<List, List[]> = {
  inbox: ['next', 'waiting', 'someday'],
  next: ['waiting', 'someday'],
  waiting: ['next', 'someday'],
  someday: ['next', 'waiting'],
}

// The item in hand: the inbox's open item, or a list row opened in place.
export function OpenTask({ task, projects, onClose }: { task: Task; projects: string[]; onClose?: () => void }) {
  const inbox = task.list === 'inbox'
  const [project, setLocal] = useState<string | null>(task.project)
  const [text, setText] = useState(task.text)
  useEffect(() => {
    setLocal(task.project)
    setText(task.text)
  }, [task.id, task.project, task.text])

  const choose = (p: string | null) => {
    setLocal(p)
    if (!inbox) setProject(task.id, p)
  }
  const saveText = () => edit(task.id, text)
  const go = (list: List) => {
    saveText()
    move(task.id, list, project)
    onClose?.()
  }

  return (
    <div className="card now open">
      <div className="text">
        <span className="nowdot" aria-hidden="true" />
        {inbox ? (
          <span className="st">{task.text}</span>
        ) : (
          <textarea
            className="edit"
            aria-label="Task"
            rows={Math.max(1, Math.ceil(text.length / 28))}
            value={text}
            onChange={e => setText(e.target.value)}
            onBlur={saveText}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault()
                ;(e.target as HTMLTextAreaElement).blur()
              }
            }}
          />
        )}
      </div>
      <ProjectSeg projects={projects} value={project} onChange={choose} />
      <div className="actions">
        {OTHERS[task.list].map((l, i) =>
          inbox && i === 0 ? (
            <button key={l} className="tap" onClick={() => go(l)}>
              <span className="pb s">{l}</span>
            </button>
          ) : (
            <button key={l} className="tap" onClick={() => go(l)}>
              <span className="box l">{l}</span>
            </button>
          ),
        )}
      </div>
      <div className="smalls">
        {inbox && (
          <button className="ul" onClick={() => done(task.id, 'done')}>
            did it now
          </button>
        )}
        {task.list === 'next' && !task.today && (
          <button
            className="ul"
            onClick={() => {
              makeToday(task.id)
              onClose?.()
            }}
          >
            make today's one thing
          </button>
        )}
        <button
          className="ul"
          onClick={() => {
            remove(task.id)
            onClose?.()
          }}
        >
          delete
        </button>
      </div>
    </div>
  )
}
