import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'

type Drag = { id: string; from: number; to: number; dy: number; shift: number }
export type RowProps = { style?: CSSProperties; 'data-dragging'?: boolean }
type Grab = { y: number; startY: number; from: number; rows: DOMRect[] }

const EDGE = 80 // Dragging this close to the top or bottom of the screen scrolls the page.

/** How far the dragged row has moved, and which position it would drop into. */
function locate({ y, startY, from, rows }: Grab) {
  const row = rows[from]
  const furthest = [rows[0].top - row.top, rows[rows.length - 1].bottom - row.bottom]
  const dy = Math.min(furthest[1], Math.max(furthest[0], y + window.scrollY - startY))
  // Rows swap once the dragged one covers half of its neighbor.
  const to = rows.filter((r, i) => {
    const middle = r.top + r.height / 2
    return i < from ? row.top + dy > middle : i > from && row.bottom + dy > middle
  }).length
  return { dy, to }
}

/**
 * Reordering by dragging a handle, with a mouse or a finger. The up and down
 * keys work on a focused handle too. Spread row() on each <li> and handle() on
 * a button inside it. The <li>s must be in the same order as ids.
 */
export function useDragOrder(ids: string[], onMove: (ids: string[]) => void) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const grab = useRef<Grab | null>(null)

  const move = (id: string, to: number) => {
    const next = ids.filter((x) => x !== id)
    next.splice(to, 0, id)
    if (next.join() !== ids.join()) onMove(next)
  }
  const latest = useRef(move)
  latest.current = move

  const id = drag?.id
  const order = ids.join()
  useEffect(() => {
    if (!id) return
    const update = () => setDrag((d) => d && { ...d, ...locate(grab.current!) })
    const onPointerMove = (e: globalThis.PointerEvent) => {
      grab.current!.y = e.clientY
      update()
    }
    const cancel = () => setDrag(null)
    const drop = () => {
      latest.current(id, locate(grab.current!).to)
      cancel()
    }
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') cancel() }
    let frame = requestAnimationFrame(function scroll() {
      const { y } = grab.current!
      const by = y < EDGE ? -8 : y > window.innerHeight - EDGE ? 8 : 0
      const before = window.scrollY
      if (by) window.scrollBy(0, by)
      if (window.scrollY !== before) update()
      frame = requestAnimationFrame(scroll)
    })
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', drop)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', onKey)
      // Also lets go if another device changes the list mid-drag.
      cancel()
    }
  }, [id, order])

  return {
    row(rowId: string): RowProps {
      if (!drag) return {}
      if (rowId === drag.id) return { 'data-dragging': true, style: { position: 'relative', zIndex: 10, transform: `translateY(${drag.dy}px)` } }
      const at = ids.indexOf(rowId)
      const by = at > drag.from && at <= drag.to ? -drag.shift : at < drag.from && at >= drag.to ? drag.shift : 0
      return { style: { transform: `translateY(${by}px)`, transition: 'transform 150ms' } }
    },
    handle: (rowId: string) => ({
      onPointerDown(e: PointerEvent<HTMLElement>) {
        if (e.button !== 0 || !e.isPrimary || ids.length < 2) return
        e.currentTarget.setPointerCapture(e.pointerId)
        const rows = [...e.currentTarget.closest('li')!.parentElement!.children].map((li) => li.getBoundingClientRect())
        const from = ids.indexOf(rowId)
        grab.current = { y: e.clientY, startY: e.clientY + window.scrollY, from, rows }
        setDrag({ id: rowId, from, to: from, dy: 0, shift: rows[from].height + rows[1].top - rows[0].bottom })
      },
      onKeyDown(e: KeyboardEvent<HTMLElement>) {
        const to = ids.indexOf(rowId) + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : NaN)
        if (drag || !(to >= 0 && to < ids.length)) return
        e.preventDefault()
        const button = e.currentTarget
        flushSync(() => move(rowId, to))
        button.focus() // Moving a row on the page can drop its focus.
      },
    }),
  }
}
