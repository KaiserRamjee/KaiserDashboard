import { useState, type ComponentProps } from 'react'
import { Link, NavLink } from 'react-router'
import { sectionColors } from '../lib/colors'
import { exportData } from '../lib/export'
import { useStore } from '../lib/store'
import { supabase } from '../lib/supabase'
import { Icon } from './Icon'
import { Info } from './Info'

const PAGES = [
  { to: '/', name: 'Home', icon: 'home' },
  { to: '/stats', name: 'Stats', icon: 'stats' },
  { to: '/archive', name: 'Archive', icon: 'archive' },
] as const

const rowClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm md:py-2 ${isActive ? 'bg-raised font-medium text-text' : 'text-text/80 hover:bg-raised hover:text-text'}`

type Props = { open: boolean; slim: boolean; onSlim: (slim: boolean) => void }

/** The menu. On a phone it opens over the page. On a computer it can shrink to a strip of icons. */
export function Menu({ open, slim, onSlim }: Props) {
  const { data, sections } = useStore()
  const colors = sectionColors(data.sections)
  return (
    <nav aria-label="Sections" className={`${open ? 'flex' : 'hidden'} fixed inset-x-0 top-[3.6rem] bottom-0 z-20 flex-col overflow-y-auto bg-bg p-3 pb-28 md:sticky md:top-0 md:flex md:h-dvh md:border-r md:border-line md:pb-3`}>
      <div className={`mb-4 hidden items-center md:flex ${slim ? 'justify-center' : 'justify-between pl-3'}`}>
        {!slim && <Link to="/" className="font-semibold">KaiserDashboard</Link>}
        <button className="icon-btn" aria-label={slim ? 'Show sidebar' : 'Hide sidebar'} title={slim ? 'Show sidebar' : 'Hide sidebar'} aria-expanded={!slim}
          onClick={() => onSlim(!slim)}><Icon name="sidebar" /></button>
      </div>

      <div className="space-y-0.5">
        {PAGES.map((p) => (
          <NavLink key={p.to} to={p.to} end={p.to === '/'} title={slim ? p.name : undefined}
            className={(state) => `${rowClass(state)} ${slim ? 'justify-center' : ''}`}>
            <span className="text-muted"><Icon name={p.icon} /></span>
            <span className={slim ? 'sr-only' : ''}>{p.name}</span>
          </NavLink>
        ))}
      </div>

      {!slim && (
        <>
          <div className="mt-4 mb-1 flex items-center justify-between border-t border-line pt-4 pl-3">
            <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">Sections</h2>
            <NavLink to="/sections" aria-label="Edit sections"
              className={({ isActive }) => `rounded-lg px-3 py-1.5 text-xs hover:bg-raised ${isActive ? 'bg-raised text-text' : 'text-accent-text'}`}>Edit</NavLink>
          </div>
          <div className="space-y-0.5">
            {sections.map((s) => (
              <NavLink key={s.id} to={`/section/${s.id}`} className={rowClass}>
                {/* The same color the section has on the pie chart. */}
                <span className="mx-1 size-2.5 shrink-0 rounded-[3px]" style={{ background: colors.get(s.id) }} />
                <span className="truncate">{s.name}</span>
              </NavLink>
            ))}
          </div>

          <div className="mt-auto pt-4">
            <div className="border-t border-line pt-3">
              <ExportButton />
              {/* Signs out this device only. */}
              <QuietButton onClick={() => supabase.auth.signOut({ scope: 'local' })}>Sign out</QuietButton>
            </div>
          </div>
        </>
      )}
    </nav>
  )
}

const QuietButton = (props: ComponentProps<'button'>) =>
  <button className="w-full rounded-lg px-3 py-2 text-left text-sm text-muted hover:bg-raised hover:text-text" {...props} />

function ExportButton() {
  const { setMessage } = useStore()
  const [busy, setBusy] = useState(false)
  return (
    <div className="flex items-center">
      <QuietButton disabled={busy} onClick={async () => {
        setBusy(true)
        await exportData().catch(() => setMessage("Couldn't export your data. Check your connection and try again."))
        setBusy(false)
      }}>Export data</QuietButton>
      <Info label="What does exporting do?">
        <p>Downloads a backup copy of everything here as one file. Nothing on the site changes.</p>
      </Info>
    </div>
  )
}
