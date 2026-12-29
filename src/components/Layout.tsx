import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { useNow, useRemembered, useWide } from '../lib/hooks'
import { placeName } from '../lib/places'
import { useStore } from '../lib/store'
import { duration, formatClock } from '../lib/time'
import { BigTimer } from './BigTimer'
import { FinishDialog } from './FinishDialog'
import { Icon } from './Icon'
import { Menu } from './Menu'

export function Layout() {
  const { status, load } = useStore()
  const [open, setOpen] = useState(false)
  const [big, setBig] = useState(false)
  const closeBig = useCallback(() => setBig(false), [])
  const expand = useRef<HTMLButtonElement>(null)
  const [hidden, setSlim] = useRemembered('sidebar-hidden')
  const slim = useWide() && hidden // On a phone the menu always opens in full.
  const { pathname } = useLocation()
  useEffect(() => { setOpen(false); setBig(false); window.scrollTo(0, 0) }, [pathname])

  return (
    <div className="md:grid md:grid-cols-[var(--sidebar)_1fr]" style={{ '--sidebar': slim ? '4.25rem' : '15rem' } as CSSProperties}>
      {/* The page stays as it was behind the big stopwatch, but can't be clicked or tabbed to. */}
      <div className="contents" inert={big}>
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-bg px-4 py-2 md:hidden">
          <Link to="/" className="font-semibold">KaiserDashboard</Link>
          <button className="icon-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu">
            <Icon name={open ? 'close' : 'menu'} size={22} />
          </button>
        </header>

        <Menu open={open} slim={slim} onSlim={setSlim} />

        <main className={`mx-auto w-full ${pathname === '/' ? 'max-w-6xl' : 'max-w-3xl'} min-w-0 px-4 py-6 pb-32 md:px-8 md:py-10 md:pb-32`}>
          {status === 'ready' ? <Outlet />
            : status === 'loading' ? <p className="text-muted">Loading…</p>
            : <div className="space-y-3"><p className="text-muted">Your data didn't load.</p>
                <button className="btn btn-primary" onClick={load}>Try again</button></div>}
        </main>

        <TimerBar expand={expand} onExpand={() => setBig(true)} />
      </div>

      {big && <BigTimer opener={expand} onClose={closeBig} />}
      <FinishDialog />
      <Message />
    </div>
  )
}

function TimerBar({ expand, onExpand }: { expand: RefObject<HTMLButtonElement | null>; onExpand: () => void }) {
  const { running, data, stopTimer } = useStore()
  const now = useNow(Boolean(running))
  if (!running) return null
  const item = data.items[running.item_id]
  const subtask = running.subtask_id ? data.subtasks[running.subtask_id] : null
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] md:left-(--sidebar)">
      <div className="mx-auto flex max-w-3xl items-center gap-4 px-4 py-3 md:px-8">
        <Link to={`/item/${running.item_id}`} className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{item?.name}</span>
          <span className="block truncate text-xs text-muted">{subtask?.name ?? placeName(data, item)}</span>
        </Link>
        <button ref={expand} onClick={onExpand} title="Show it big"
          className="group flex min-h-10 items-center gap-2 rounded-lg text-xl font-semibold tabular-nums">
          {formatClock(duration(running, now))}
          <span className="text-muted group-hover:text-text"><Icon name="expand" /></span>
          <span className="sr-only">Show it big</span>
        </button>
        <button className="btn btn-primary" onClick={() => stopTimer(running.id)}><Icon name="stop" />Stop</button>
      </div>
    </div>
  )
}

function Message() {
  const { message, setMessage } = useStore()
  useEffect(() => {
    if (!message) return
    const id = setTimeout(() => setMessage(null), 6000)
    return () => clearTimeout(id)
  }, [message, setMessage])
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4">
      {message && <p className="rounded-lg border border-line bg-raised px-4 py-2.5 text-sm shadow-lg">{message}</p>}
    </div>
  )
}
