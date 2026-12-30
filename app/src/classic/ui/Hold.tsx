import { type ReactNode, useEffect, useRef } from 'react'

const LONG = 500 // ms

// A row that also answers to press and hold; a right click or the menu key does
// the same. The tap that ends a hold is swallowed, and moving calls it off, so
// scrolling never sets it off.
export function Hold({ className, onHold, children }: { className: string; onHold: () => void; children: ReactNode }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const from = useRef({ x: 0, y: 0 })
  const fired = useRef(false)
  const stop = () => clearTimeout(timer.current)
  useEffect(() => stop, [])
  const fire = () => {
    stop()
    if (fired.current) return
    fired.current = true
    navigator.vibrate?.(10)
    onHold()
  }
  const release = () => {
    stop()
    setTimeout(() => (fired.current = false), 50) // after the click that follows
  }
  return (
    <div
      className={`${className} hold`}
      onPointerDown={e => {
        fired.current = false
        from.current = { x: e.clientX, y: e.clientY }
        stop()
        if (e.button === 0) timer.current = setTimeout(fire, LONG)
      }}
      onPointerMove={e => {
        if (Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) > 10) stop()
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerLeave={stop}
      onContextMenu={e => {
        e.preventDefault()
        fire()
        if (e.button !== 2) release()
      }}
      onClickCapture={e => {
        if (!fired.current) return
        fired.current = false
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      {children}
    </div>
  )
}
