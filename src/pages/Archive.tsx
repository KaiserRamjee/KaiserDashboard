import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { RestoreButton } from '../components/Archiving'
import { Empty } from '../components/ui'
import { useItemTotals, useNow } from '../lib/hooks'
import { archivedAt, placeName } from '../lib/places'
import { formatStat } from '../lib/stats'
import { useStore } from '../lib/store'
import { dayOf, formatDayInline, formatDuration } from '../lib/time'

export function Archive() {
  const { data, sessions, subtasks, stats, statValues, running } = useStore()
  const now = useNow(Boolean(running))
  const today = dayOf(now)
  const [search, setSearch] = useState('')

  // Sections and subsections, each with the items inside it.
  const groups = [
    ...Object.values(data.sections).map((s) => ({
      ...s, table: 'sections' as const, place: '', restorable: true,
      inside: Object.values(data.items).filter((i) => i.section_id === s.id),
    })),
    ...Object.values(data.subsections).map((s) => ({
      ...s, table: 'subsections' as const, place: data.sections[s.section_id]?.name ?? '',
      // One in an archived section comes back with the section.
      restorable: !data.sections[s.section_id]?.archived_at,
      inside: Object.values(data.items).filter((i) => i.subsection_id === s.id),
    })),
  ].filter((g) => g.archived_at)
  const items = Object.values(data.items).filter((i) => !i.general && archivedAt(data, i))

  const totals = useItemTotals(now)

  // Everything written about an item, so a search can match any of it.
  const text = useMemo(() => {
    const map: Record<string, string> = {}
    const put = (id: string, ...words: string[]) => { map[id] = `${map[id] ?? ''} ${words.join(' ')}`.toLowerCase() }
    for (const i of Object.values(data.items)) if (!i.general) put(i.id, i.name, i.notes, placeName(data, i), ...i.links.flatMap((l) => [l.label, l.url]))
    for (const s of subtasks) put(s.item_id, s.name)
    for (const s of sessions) if (s.note) put(s.item_id, s.note)
    return map
  }, [data.items, data.sections, data.subsections, subtasks, sessions])

  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (haystack: string) => words.every((w) => haystack.includes(w))
  const newest = (a: string, b: string) => Date.parse(b) - Date.parse(a)
  // General time isn't listed, so a match in its notes finds the section or subsection it's in.
  const notes = (g: (typeof groups)[number]) => g.inside.filter((i) => i.general).map((i) => text[i.id] ?? '').join(' ')
  const shownGroups = groups.filter((g) => matches(`${g.place} ${g.name} ${notes(g)}`.toLowerCase())).sort((a, b) => newest(a.archived_at!, b.archived_at!))
  const shownItems = items.filter((i) => matches(text[i.id])).sort((a, b) => newest(archivedAt(data, a)!, archivedAt(data, b)!))

  if (!groups.length && !items.length) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Archive</h1>
        <Empty>Nothing here yet. When you finish an item, subsection, or section, open it and choose Archive.</Empty>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Archive</h1>
      <input type="search" className="field" placeholder="Search names, notes, subtasks, and links" aria-label="Search the archive"
        value={search} onChange={(e) => setSearch(e.target.value)} />

      {shownGroups.length > 0 && (
        <section>
          <h2 className="heading">Sections</h2>
          <ul className="panel">{shownGroups.map((s) => {
            const inside = s.inside.filter((i) => !i.general)
            const time = s.inside.reduce((sum, i) => sum + (totals[i.id] ?? 0), 0)
            return (
              <Row key={s.id} to={`/${s.table.slice(0, -1)}/${s.id}`} name={s.name}
                detail={[...(s.place ? [s.place] : []), `${inside.length} ${inside.length === 1 ? 'item' : 'items'}`, formatDuration(time), `Archived ${formatDayInline(dayOf(Date.parse(s.archived_at!)), today)}`]}>
                {s.restorable && <RestoreButton table={s.table} id={s.id} name={s.name} />}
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
              placeName(data, i),
              formatDuration(totals[i.id] ?? 0),
              ...stats.filter((d) => d.item_id === i.id && d.id in statValues).map((d) => `${d.name}: ${formatStat(statValues[d.id], d.unit)}`),
              `Archived ${formatDayInline(dayOf(Date.parse(archivedAt(data, i)!)), today)}`,
            ]}>
              {/* An item in something archived comes back with it. */}
              {!archivedAt(data, { ...i, archived_at: null }) && <RestoreButton table="items" id={i.id} name={i.name} />}
            </Row>
          ))}</ul>
        </section>
      )}

      {!shownGroups.length && !shownItems.length && <Empty>Nothing in the archive matches that.</Empty>}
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
