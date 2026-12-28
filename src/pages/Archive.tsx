import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { RestoreButton } from '../components/Archiving'
import { Empty } from '../components/ui'
import { useNow } from '../lib/hooks'
import { formatStat } from '../lib/stats'
import { archivedAt, useStore } from '../lib/store'
import { dayOf, duration, formatDayInline, formatDuration } from '../lib/time'

export function Archive() {
  const { data, sessions, subtasks, stats, statValues, running } = useStore()
  const now = useNow(Boolean(running))
  const today = dayOf(now)
  const [search, setSearch] = useState('')

  const sections = Object.values(data.sections).filter((s) => s.archived_at)
  const items = Object.values(data.items).filter((i) => archivedAt(data, i))

  const totals = useMemo(() => {
    const map: Record<string, number> = {}
    for (const s of sessions) map[s.item_id] = (map[s.item_id] ?? 0) + duration(s, now)
    return map
  }, [sessions, now])

  // Everything written about an item, so a search can match any of it.
  const text = useMemo(() => {
    const map: Record<string, string> = {}
    const put = (id: string, ...words: string[]) => { map[id] = `${map[id] ?? ''} ${words.join(' ')}`.toLowerCase() }
    for (const i of Object.values(data.items)) put(i.id, i.name, i.notes, data.sections[i.section_id]?.name ?? '', ...i.links.flatMap((l) => [l.label, l.url]))
    for (const s of subtasks) put(s.item_id, s.name)
    for (const s of sessions) if (s.note) put(s.item_id, s.note)
    return map
  }, [data.items, data.sections, subtasks, sessions])

  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (haystack: string) => words.every((w) => haystack.includes(w))
  const newest = (a: string, b: string) => Date.parse(b) - Date.parse(a)
  const shownSections = sections.filter((s) => matches(s.name.toLowerCase())).sort((a, b) => newest(a.archived_at!, b.archived_at!))
  const shownItems = items.filter((i) => matches(text[i.id])).sort((a, b) => newest(archivedAt(data, a)!, archivedAt(data, b)!))

  if (!sections.length && !items.length) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Archive</h1>
        <Empty>Nothing here yet. When you finish an item or a section, open it and choose Archive.</Empty>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Archive</h1>
      <input type="search" className="field" placeholder="Search names, notes, subtasks, and links" aria-label="Search the archive"
        value={search} onChange={(e) => setSearch(e.target.value)} />

      {shownSections.length > 0 && (
        <section>
          <h2 className="heading">Sections</h2>
          <ul className="panel">{shownSections.map((s) => {
            const inside = Object.values(data.items).filter((i) => i.section_id === s.id)
            const time = inside.reduce((sum, i) => sum + (totals[i.id] ?? 0), 0)
            return (
              <Row key={s.id} to={`/section/${s.id}`} name={s.name}
                detail={[`${inside.length} ${inside.length === 1 ? 'item' : 'items'}`, formatDuration(time), `Archived ${formatDayInline(dayOf(Date.parse(s.archived_at!)), today)}`]}>
                <RestoreButton table="sections" id={s.id} name={s.name} />
              </Row>
            )
          })}</ul>
        </section>
      )}

      {shownItems.length > 0 && (
        <section>
          <h2 className="heading">Items</h2>
          <ul className="panel">{shownItems.map((i) => (
            <Row key={i.id} to={`/item/${i.id}`} name={i.name} detail={[
              data.sections[i.section_id]?.name,
              formatDuration(totals[i.id] ?? 0),
              ...stats.filter((d) => d.item_id === i.id && d.id in statValues).map((d) => `${d.name}: ${formatStat(statValues[d.id], d.unit)}`),
              `Archived ${formatDayInline(dayOf(Date.parse(archivedAt(data, i)!)), today)}`,
            ]}>
              {/* An item in an archived section comes back with the section. */}
              {!data.sections[i.section_id]?.archived_at && <RestoreButton table="items" id={i.id} name={i.name} />}
            </Row>
          ))}</ul>
        </section>
      )}

      {!shownSections.length && !shownItems.length && <Empty>Nothing in the archive matches that.</Empty>}
    </div>
  )
}

function Row({ to, name, detail, children }: { to: string; name: string; detail: string[]; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 border-b border-line py-2 pr-3 pl-4 last:border-0">
      <Link to={to} className="min-w-0 flex-1 py-1">
        <span className="block truncate font-medium">{name}</span>
        <span className="block text-sm text-muted">{detail.join(' · ')}</span>
      </Link>
      {children}
    </li>
  )
}
