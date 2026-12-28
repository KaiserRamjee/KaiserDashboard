import { useState, type ReactNode } from 'react'

type State = { x: number; y: number; content: ReactNode } | null

/** A label that follows what's under the mouse. Everything it says is also on the page or in a label. */
export function useTip() {
  const [tip, setTip] = useState<State>(null)
  const show = (x: number, y: number, content: ReactNode) => setTip({ x, y, content })
  const hide = () => setTip(null)
  const node = tip && (
    <div aria-hidden="true" className="pointer-events-none fixed z-40 -translate-x-1/2 -translate-y-full rounded-lg border border-line bg-raised px-2.5 py-1.5 text-sm whitespace-nowrap shadow-lg"
      style={{ left: Math.max(90, Math.min(tip.x, document.documentElement.clientWidth - 90)), top: tip.y - 8 }}>
      {tip.content}
    </div>
  )
  return { show, hide, node }
}
