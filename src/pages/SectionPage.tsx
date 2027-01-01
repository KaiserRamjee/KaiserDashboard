import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArchivedNotice } from '../components/Archiving'
import { GeneralTime, PlaceTotal } from '../components/GeneralTime'
import { ItemList } from '../components/ItemList'
import { AddForm, DragHandle, TimerButton } from '../components/ui'
import { YearCalendar } from '../components/YearCalendar'
import { useDragOrder } from '../lib/drag'
import { useItemTotals, useNow } from '../lib/hooks'
import { byOrder, endOf, generalKey } from '../lib/places'
import { useStore } from '../lib/store'
import { dayOf, formatDuration } from '../lib/time'
import type { Section } from '../lib/types'
import { NotFound } from './NotFound'

export function SectionPage() {
  const { id = '' } = useParams()
  const { data, running } = useStore()
  const now = useNow(Boolean(running))
  const section = data.sections[id]
  if (!section) return <NotFound />
  const place = { section_id: id, subsection_id: null }

  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 text-2xl font-semibold break-words">{section.name}</h1>
          {!section.archived_at && <TimerButton itemId={generalKey(data.items, place)} name={section.name} />}
        </div>
        <PlaceTotal place={place} now={now} archived={Boolean(section.archived_at)} />
      </header>
      {section.archived_at && <ArchivedNotice table="sections" row={section} today={dayOf(now)} />}
      <Subsections key={id} section={section} now={now} />
      <ItemList section={section} now={now} />
      <GeneralTime place={place} now={now} />
      {/* The key starts it at the newest week again when moving between sections. */}
      <YearCalendar key={`year-${id}`} sectionId={id} />
    </div>
  )
}

function Subsections({ section, now }: { section: Section; now: number }) {
  const { data, add, reorder } = useStore()
  const totals = useItemTotals(now)
  const [ordering, setOrdering] = useState(false)
  const [adding, setAdding] = useState(false)
  const list = Object.values(data.subsections).filter((s) => s.section_id === section.id && !s.archived_at).sort(byOrder)
  const { row, handle } = useDragOrder(list.map((s) => s.id), (ids) => reorder('subsections', ids))
  const items = Object.values(data.items)
  if (section.archived_at && !list.length) return null

  return (
    <section>
      <div className="mb-2 flex min-h-10 items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-muted">Subsections</h2>
        {!section.archived_at && (
          <span className="flex gap-2">
            {list.length > 1 && (
              <button className="btn btn-quiet" aria-label={ordering ? 'Done reordering subsections' : 'Reorder subsections'} onClick={() => setOrdering(!ordering)}>
                {ordering ? 'Done' : 'Reorder'}
              </button>
            )}
            <button className="btn btn-quiet" aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? 'Close' : 'Add subsection'}</button>
          </span>
        )}
      </div>
      {list.length > 0 && (
        <ul className="panel">{list.map((s) => {
          const inside = items.filter((i) => i.subsection_id === s.id)
          const count = inside.filter((i) => !i.general && !i.archived_at).length
          const time = inside.reduce((sum, i) => sum + (totals[i.id] ?? 0), 0)
          return (
            <li key={s.id} className="flex items-center gap-2 border-b border-line py-2 pr-3 pl-4 last:border-0" {...row(s.id)}>
              <Link to={`/subsection/${s.id}`} className="min-w-0 flex-1 py-1">
                <span className="block font-medium break-words">{s.name}</span>
                <span className="block text-sm break-words text-muted">{count} {count === 1 ? 'item' : 'items'} · {formatDuration(time)}</span>
              </Link>
              {ordering && <DragHandle name={s.name} {...handle(s.id)} />}
            </li>
          )
        })}</ul>
      )}
      {adding && (
        <div className="mt-2">
          <AddForm label="New subsection" onAdd={(name) => add('subsections', { section_id: section.id, name, sort_order: endOf(list) })} />
        </div>
      )}
    </section>
  )
}
