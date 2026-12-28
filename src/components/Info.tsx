import { useId, useRef, type ReactNode } from 'react'

const GAP = 8

/** A small "i" that opens a short explanation. Works by click, tap, or keyboard. */
export function Info({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)

  // Placed under the button, or above it when there's no room, and kept on screen.
  function place() {
    const b = button.current!.getBoundingClientRect()
    const { offsetWidth: width, offsetHeight: height, style } = box.current!
    const left = b.left + b.width / 2 - width / 2
    const below = b.bottom + GAP
    style.left = `${Math.max(GAP, Math.min(left, document.documentElement.clientWidth - width - GAP))}px`
    style.top = `${below + height > window.innerHeight - GAP ? Math.max(GAP, b.top - GAP - height) : below}px`
    style.visibility = 'visible'
    window.addEventListener('scroll', () => box.current?.hidePopover(), { once: true })
  }

  return (
    <>
      <button ref={button} type="button" aria-label={label} popoverTarget={id}
        className="group inline-flex size-10 shrink-0 items-center justify-center rounded-lg">
        <span aria-hidden="true" className="flex size-5 items-center justify-center rounded-full border border-muted text-xs font-semibold text-muted group-hover:border-text group-hover:text-text">i</span>
      </button>
      {/* Hidden until it's been placed, so it never flashes in the wrong spot. */}
      <div ref={box} id={id} popover="auto" role="note" style={{ visibility: 'hidden' }}
        onToggle={(e) => { if (e.newState === 'open') place(); else box.current!.style.visibility = 'hidden' }}
        className="fixed inset-auto m-0 w-72 max-w-[calc(100vw-1rem)] space-y-2 rounded-lg border border-line bg-raised p-3 text-sm font-normal text-text shadow-lg">
        {children}
      </div>
    </>
  )
}
