import { type ComponentProps, useEffect, useState } from 'react'

// A text area as tall as its words: the same words lie behind it and hold it open, so nothing is measured.
export function Grow({ className = '', value, ...rest }: ComponentProps<'textarea'> & { value: string }) {
  return (
    <span className={`grow ${className}`} data-words={`${value || rest.placeholder || ''} `}>
      <textarea rows={1} value={value} {...rest} />
    </span>
  )
}

// How tall the page is above the on-screen keyboard: some phones lay the keyboard over the page and only say so here.
export function useSeen(): number | undefined {
  const [h, setH] = useState<number>()
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const f = () => setH(vv.scale === 1 ? vv.height : undefined)
    f()
    vv.addEventListener('resize', f)
    return () => vv.removeEventListener('resize', f)
  }, [])
  return h
}
