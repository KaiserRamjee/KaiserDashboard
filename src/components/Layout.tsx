import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { exportData } from '../lib/export'
import { useNow } from '../lib/hooks'
import { placeName } from '../lib/places'
import { useStore } from '../lib/store'
import { supabase } from '../lib/supabase'
import { duration, formatClock } from '../lib/time'
import { FinishDialog } from './FinishDialog'
import { Icon } from './Icon'
import { Info } from './Info'

const navClass = ({ isActive }: { isActive: boolean }) =>
  `block truncate rounded-lg px-3 py-2.5 text-sm md:py-2 ${isActive ? 'bg-raised text-text' : 'text-muted hover:bg-raised hover:text-text'}`

export function Layout() {
  const { sections, status, load } = useStore()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => { setOpen(false); window.scrollTo(0, 0) }, [pathname])

  return (
    <div className="md:grid md:grid-cols-[15rem_1fr]">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-bg px-4 py-2 md:hidden">
        <Link to="/" className="font-semibold">KaiserDashboard</Link>
        <button className="icon-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu">
          <Icon name={open ? 'close' : 'menu'} size={22} />
        </button>
      </header>

      <nav aria-label="Sections" className={`${open ? 'flex' : 'hidden'} fixed inset-x-0 top-[3.6rem] bottom-0 z-20 flex-col gap-0.5 overflow-y-auto bg-bg p-3 pb-28 md:sticky md:top-0 md:flex md:h-dvh md:border-r md:border-line md:pb-3`}>
        <Link to="/" className="mb-3 hidden px-3 pt-2 font-semibold md:block">KaiserDashboard</Link>
        <NavLink to="/" end className={navClass}>Home</NavLink>
        <NavLink to="/calendar" className={navClass}>Calendar</NavLink>
        <NavLink to="/stats" className={navClass}>Stats</NavLink>
        <p className="mt-4 mb-1 px-3 text-xs text-muted">Sections</p>
        {sections.map((s) => <NavLink key={s.id} to={`/section/${s.id}`} className={navClass}>{s.name}</NavLink>)}
        <NavLink to="/sections" className={({ isActive }) => `${navClass({ isActive })} mt-1`}>Edit sections</NavLink>
        <NavLink to="/archive" className={({ isActive }) => `${navClass({ isActive })} mt-4`}>Archive</NavLink>
        <ExportButton />
        {/* Signs out this device only. */}
        <button className="rounded-lg px-3 py-2 text-left text-sm text-muted hover:bg-raised hover:text-text"
          onClick={() => supabase.auth.signOut({ scope: 'local' })}>Sign out</button>
      </nav>

      <main className={`mx-auto w-full ${pathname === '/calendar' ? 'max-w-6xl' : 'max-w-3xl'} min-w-0 px-4 py-6 pb-32 md:px-8 md:py-10 md:pb-32`}>
        {status === 'ready' ? <Outlet />
          : status === 'loading' ? <p className="text-muted">Loading…</p>
          : <div className="space-y-3"><p className="text-muted">Your data didn't load.</p>
              <button className="btn btn-primary" onClick={load}>Try again</button></div>}
      </main>

      <TimerBar />
      <FinishDialog />
      <Message />
    </div>
  )
}

function ExportButton() {
  const { setMessage } = useStore()
  const [busy, setBusy] = useState(false)
  return (
    <div className="mt-auto flex items-center">
      <button className="flex-1 rounded-lg px-3 py-2 text-left text-sm text-muted hover:bg-raised hover:text-text" disabled={busy}
        onClick={async () => {
          setBusy(true)
          await exportData().catch(() => setMessage("Couldn't export your data. Check your connection and try again."))
          setBusy(false)
        }}>Export data</button>
      <Info label="What does exporting do?">
        <p>Downloads a backup copy of everything here as one file. Nothing on the site changes.</p>
      </Info>
    </div>
  )
}

function TimerBar() {
  const { running, data, stopTimer } = useStore()
  const now = useNow(Boolean(running))
  if (!running) return null
  const item = data.items[running.item_id]
  const subtask = running.subtask_id ? data.subtasks[running.subtask_id] : null
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] md:left-60">
      <div className="mx-auto flex max-w-3xl items-center gap-4 px-4 py-3 md:px-8">
        <Link to={`/item/${running.item_id}`} className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{item?.name}</span>
          <span className="block truncate text-xs text-muted">{subtask?.name ?? placeName(data, item)}</span>
        </Link>
        <span role="timer" className="text-xl font-semibold tabular-nums">{formatClock(duration(running, now))}</span>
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
