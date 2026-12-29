import { useState } from 'react'

/** The parts of Home that can be moved, in the order they start in. */
export const BLOCKS = {
  sections: 'Sections',
  sessions: "Today's sessions",
  upcoming: 'Today and tomorrow',
  calendar: 'Calendar',
  due: 'Due soon',
  recent: 'Recent',
  year: 'Last 12 months',
}
export type Block = keyof typeof BLOCKS
const START = Object.keys(BLOCKS) as Block[]
const KEY = 'home-order'

/** Reads a saved order. Anything unknown is dropped, and anything missing goes at the end. */
export function readOrder(saved: string | null): Block[] {
  const known = (saved ?? '').split(',').filter((b): b is Block => START.includes(b as Block))
  return [...new Set([...known, ...START])]
}

/** The order of Home on this device. */
export function useHomeOrder(): [Block[], (order: string[]) => void] {
  const [order, setOrder] = useState(() => {
    try { return readOrder(localStorage.getItem(KEY)) } catch { return START }
  })
  return [order, (next) => {
    setOrder(readOrder(next.join()))
    try { localStorage.setItem(KEY, next.join()) } catch { /* Still works until the page closes. */ }
  }]
}
