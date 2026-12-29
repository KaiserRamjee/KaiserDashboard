import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useFullscreen, useNow, useScreenOn } from '../lib/hooks'
import { placeName } from '../lib/places'
import { useStore } from '../lib/store'
import { dayOf, dayStart, duration, durationOnDay, formatClock, formatDuration } from '../lib/time'
import { Icon } from './Icon'

/** The stopwatch filling the whole window. Closing it leaves the stopwatch running. */
export function BigTimer({ opener, onClose }: { opener: RefObject<HTMLButtonElement | null>; onClose: () => void }) {
  const { running, data, sessions, stopTimer } = useStore()
  const now = useNow(true)
  const fullscreen = useFullscreen()
  const view = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const stoppedHere = useRef<string>(undefined)
  useScreenOn()

  const [id, setId] = useState(running?.id)
  if (running && running.id !== id) setId(running.id)
  const session = id ? data.sessions[id] : undefined

  // Switching items on another device arrives as a stop and then a start, so
  // wait a moment before treating a stop from elsewhere as the end.
  useEffect(() => {
    if (running) return
    const wait = setTimeout(onClose, stoppedHere.current === id ? 0 : 1500)
    return () => clearTimeout(wait)
  }, [running, id, onClose])

  useEffect(() => {
    // While full screen, Escape only leaves full screen.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    const page = document.documentElement
    page.style.overflow = 'hidden'
    view.current?.focus()
    return () => {
      page.style.overflow = ''
      opener.current?.focus({ preventScroll: true })
    }
  }, [opener])

  const itemId = session?.item_id
  const today = dayOf(now)
  // Finished sessions don't change every second, so only the running one is added up each time.
  const earlier = useMemo(() => {
    const start = dayStart(today)
    return sessions
      .filter((s) => s.item_id === itemId && s.ended_at && Date.parse(s.ended_at) > start)
      .reduce((sum, s) => sum + durationOnDay(s, today, 0), 0)
  }, [sessions, itemId, today])

  if (!session) return null
  const item = data.items[session.item_id]
  const subtask = session.subtask_id ? data.subtasks[session.subtask_id] : null
  const clock = formatClock(duration(session, now))
  // Roughly how wide the clock is, in ems, so it fills the window at any length.
  const ems = [...clock].reduce((sum, c) => sum + (c === ':' ? 0.34 : 0.66), 0)

  async function stop() {
    stoppedHere.current = id
    setBusy(true)
    if (!(await stopTimer(id!))) stoppedHere.current = undefined
    setBusy(false)
  }

  return (
    <div ref={view} role="dialog" aria-modal="true" aria-label="Stopwatch" tabIndex={-1}
      className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-bg pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] outline-none">
      {/* On a phone held sideways, these float in the corner to leave room for the rest. */}
      <div className="flex justify-end gap-1 p-3 [@media(max-height:30rem)]:absolute [@media(max-height:30rem)]:top-0 [@media(max-height:30rem)]:right-[env(safe-area-inset-right)]">
        {fullscreen.available && (
          <button className="icon-btn" onClick={fullscreen.toggle} aria-label={fullscreen.on ? 'Leave full screen' : 'Full screen'}>
            <Icon name={fullscreen.on ? 'shrink' : 'expand'} size={22} />
          </button>
        )}
        <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" size={22} /></button>
      </div>
      <div className="m-auto flex w-full flex-col items-center gap-[2dvh] px-6 pb-6 text-center [@media(max-height:30rem)]:py-3">
        <div className="max-w-full [@media(max-height:30rem)]:px-20">
          <p className="text-[clamp(1.25rem,4dvh,2.5rem)] leading-tight font-semibold text-balance wrap-anywhere">{item?.name}</p>
          <p className="mt-1 text-[clamp(0.875rem,2.5dvh,1.5rem)] text-muted wrap-anywhere">{subtask?.name ?? placeName(data, item)}</p>
        </div>
        <p role="timer" className="leading-none font-semibold whitespace-nowrap tabular-nums"
          style={{ fontSize: `min(50dvh, calc((100vw - 4rem) / ${ems}))` }}>{clock}</p>
        <p className="text-[clamp(0.875rem,2.5dvh,1.5rem)] text-muted">
          Today on this item: {formatDuration(earlier + (session.ended_at ? 0 : durationOnDay(session, today, now)))}
        </p>
        <button className="btn btn-primary mt-[1dvh] min-h-12 px-6 text-base" onClick={stop} disabled={busy || !running}>
          <Icon name="stop" size={20} />Stop
        </button>
      </div>
    </div>
  )
}
