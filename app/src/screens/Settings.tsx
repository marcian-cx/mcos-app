import { design, setDesign, type Design } from '../lib/design.ts'
import { signOut } from '../lib/github.ts'

const DESIGNS: [Design, string][] = [
  ['classic', 'classic'],
  ['paper', 'cut paper'],
]

// Shared by both designs. The data is the same under either.
export function Settings() {
  return (
    <div className="scroll">
      <div className="head">
        <h1 className="m">settings</h1>
      </div>
      <div className="stack">
        <section className="card">
          <div className="sh">
            <h2>design</h2>
          </div>
          <div className="seg l" role="group" aria-label="Design">
            {DESIGNS.map(([d, name]) => (
              <button key={d} aria-pressed={d === design()} onClick={() => setDesign(d)}>
                {name}
              </button>
            ))}
          </div>
        </section>
        <div className="actions">
          <button
            className="ul tap"
            onClick={() => {
              signOut()
              location.reload()
            }}
          >
            sign out
          </button>
        </div>
      </div>
    </div>
  )
}
