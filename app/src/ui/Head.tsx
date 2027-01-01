import { type ReactNode, useEffect, useRef } from 'react'
import { settle } from '../lib/settle.js'
import { useStore } from '../lib/store.ts'

// The head of a page, and how it settles as the page scrolls: lib/settle.js, the same file as in Kanso body.
// back: the place it goes to and its address. sub: one quiet line. n: the number, cap its caption, short the caption beside it
// once settled. pic: the picture, mini what stands for it at 36px. under: what else stands in the first column on a wide screen.
export function Head({
  back,
  name,
  sub,
  n,
  cap,
  short,
  pic,
  mini,
  under,
}: {
  back?: [string, string]
  name: string
  sub?: ReactNode
  n?: number | string
  cap?: string
  short?: string
  pic?: ReactNode
  mini?: ReactNode
  under?: ReactNode
}) {
  const head = useRef<HTMLElement>(null)
  // the sync button's corner, wider while it shows counts
  const counts = useStore(s => (s.changes > 0 ? 1 : 0) + (s.incoming > 0 ? 1 : 0))
  useEffect(() => settle(head.current!), [counts])
  return (
    <div className="first">
      <header className="stl" ref={head} data-keep={52 + counts * 44}>
        <div className={`stl-in${n === undefined ? ' np' : ''}${pic ? '' : ' nopic'}`}>
          {back && (
            <a className="stl-back" href={back[1]} aria-label={`back to ${back[0]}`}>
              ‹<span className="stl-to"> {back[0]}</span>
            </a>
          )}
          <h1 className="stl-name">{name}</h1>
          {sub && <div className="stl-sub">{sub}</div>}
          {n !== undefined && (
            <>
              <span className="stl-num">{n}</span>
              <div className="stl-cap">{cap}</div>
              {short && (
                <span className="stl-short" aria-hidden="true">
                  {short}
                </span>
              )}
            </>
          )}
          {pic && <div className="stl-pic">{pic}</div>}
          {mini && (
            <div className="stl-mini" aria-hidden="true">
              {mini}
            </div>
          )}
        </div>
        <i className="stl-line" aria-hidden="true" />
      </header>
      {under && <div className="stl-under">{under}</div>}
    </div>
  )
}
