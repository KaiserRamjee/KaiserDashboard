import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useCurrent, useFullscreen, useScreenOn } from '../lib/hooks'
import { itemName, placeName } from '../lib/places'
import { clockFor, onBreak } from '../lib/pomodoro'
import { useStore } from '../lib/store'
import { dayOf, dayStart, durationOnDay, formatDuration } from '../lib/time'
import { Icon } from './Icon'
import { LengthsDialog } from './LengthsDialog'

/** The stopwatch, or Pomodoro, filling the whole window. Closing it leaves the stopwatch running. */
export function BigTimer({ opener, onClose }: { opener: RefObject<HTMLButtonElement | null>; onClose: () => void }) {
  const { data, sessions, lengths, startTimer, stopTimer, endBreak, update } = useStore()
  const { current, now } = useCurrent()
  const fullscreen = useFullscreen()
  const view = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [changing, setChanging] = useState(false)
  const stoppedHere = useRef<string>(undefined)
  useScreenOn()

  const [id, setId] = useState(current?.id)
  if (current && current.id !== id) setId(current.id)
  const session = id ? data.sessions[id] : undefined

  // Switching items on another device arrives as a stop and then a start, so
  // wait a moment before treating a stop from elsewhere as the end.
  const showing = Boolean(current)
  useEffect(() => {
    if (showing) return
    const wait = setTimeout(onClose, stoppedHere.current === id ? 0 : 1500)
    return () => clearTimeout(wait)
  }, [showing, id, onClose])

  useEffect(() => {
    // Escape closes an open box or leaves full screen first.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement && !document.querySelector('dialog[open]')) onClose()
    }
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
  const resting = onBreak(session)
  const clock = clockFor(session, lengths, now)
  // Roughly how wide the clock is, in ems, so it fills the window at any length.
  // At least as wide as +25:00, so it doesn't change size during a Pomodoro.
  const ems = Math.max(3.64, [...clock.text].reduce((sum, c) => sum + (c === ':' ? 0.34 : 0.66), 0))

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    await action()
    setBusy(false)
  }
  /** Runs something that ends with nothing to show. */
  const finish = (action: () => Promise<boolean>) => run(async () => {
    stoppedHere.current = id
    if (!(await action())) stoppedHere.current = undefined
  })
  const button = 'btn min-h-12 px-5 text-base'
  const off = busy || !current

  return (
    <div ref={view} role="dialog" aria-modal="true" aria-label="Stopwatch" tabIndex={-1}
      className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-bg pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] outline-none">
      {/* On a phone held sideways, these float in the corner to leave room for the rest. */}
      <div className="flex gap-1 p-3 [@media(max-height:30rem)]:absolute [@media(max-height:30rem)]:top-0 [@media(max-height:30rem)]:right-[env(safe-area-inset-right)] [@media(max-height:30rem)]:left-[env(safe-area-inset-left)]">
        {session.pomodoro && (
          <button className="min-h-10 rounded-lg px-2 text-sm text-muted tabular-nums hover:bg-raised hover:text-text"
            title="Change the work and break lengths" onClick={() => setChanging(true)}>{lengths.focus} / {lengths.rest} min</button>
        )}
        <span className="flex-1" />
        {fullscreen.available && (
          <button className="icon-btn" onClick={fullscreen.toggle} aria-label={fullscreen.on ? 'Leave full screen' : 'Full screen'}>
            <Icon name={fullscreen.on ? 'shrink' : 'expand'} size={22} />
          </button>
        )}
        <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" size={22} /></button>
      </div>
      <div className="m-auto flex w-full flex-col items-center gap-[2dvh] px-6 pb-6 text-center [@media(max-height:30rem)]:py-3">
        <div className="max-w-full [@media(max-height:30rem)]:px-20">
          <p className="text-[clamp(1.25rem,4dvh,2.5rem)] leading-tight font-semibold text-balance wrap-anywhere">{resting ? 'Break' : item?.name}</p>
          <p className="mt-1 text-[clamp(0.875rem,2.5dvh,1.5rem)] text-muted wrap-anywhere">{resting ? itemName(data, item) : subtask?.name ?? placeName(data, item)}</p>
        </div>
        <p role="timer" className={`leading-none font-semibold whitespace-nowrap tabular-nums ${clock.over ? 'text-accent-text' : ''}`}
          style={{ fontSize: `min(50dvh, calc((100vw - 4rem) / ${ems}))` }}>{clock.text}</p>
        {clock.part !== null && (
          <div aria-hidden="true" className="h-1.5 w-full max-w-xl overflow-hidden rounded-full bg-raised">
            <div className="h-full rounded-full bg-accent" style={{ width: `${clock.part * 100}%` }} />
          </div>
        )}
        <p className="text-[clamp(0.875rem,2.5dvh,1.5rem)] text-muted">
          {item?.general ? 'General time today' : 'Today on this item'}: {formatDuration(earlier + (session.ended_at ? 0 : durationOnDay(session, today, now)))}
        </p>
        <div className="mt-[1dvh] flex flex-wrap justify-center gap-2">
          {resting ? <>
            <button className={`${button} btn-primary`} disabled={off} onClick={() => run(() => startTimer(session.item_id, session.subtask_id))}>
              <Icon name="play" size={20} />Start
            </button>
            <button className={`${button} btn-quiet`} disabled={off} onClick={() => finish(() => endBreak(session.id))}>Done</button>
          </> : <>
            {session.pomodoro && (
              <button className={`${button} btn-quiet`} disabled={off} onClick={() => run(() => stopTimer(session.id, true))}>Break</button>
            )}
            <button className={`${button} btn-primary`} disabled={off} onClick={() => finish(() => stopTimer(session.id))}>
              <Icon name="stop" size={20} />Stop
            </button>
            <button className={`${button} btn-quiet`} disabled={off}
              onClick={() => run(() => update('sessions', session.id, { pomodoro: session.pomodoro ? null : 'focus' }))}>
              {session.pomodoro ? 'Stopwatch' : 'Pomodoro'}
            </button>
          </>}
        </div>
      </div>
      {changing && <LengthsDialog onClose={() => setChanging(false)} />}
    </div>
  )
}
