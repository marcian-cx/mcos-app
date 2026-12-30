import { type Mark } from '../../lib/derive.ts'

// Three weeks of days, oldest first.
export function Marks({ marks }: { marks: Mark[] }) {
  return (
    <div className="marks" aria-hidden="true">
      {[0, 7, 14].map(w => (
        <div key={w} className="week">
          {marks.slice(w, w + 7).map((k, i) => (
            <span key={i} className={`mk ${k}`} />
          ))}
        </div>
      ))}
    </div>
  )
}
