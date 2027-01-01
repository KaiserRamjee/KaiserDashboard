import { useState } from 'react'
import { Link } from 'react-router'
import { useDragOrder } from '../lib/drag'
import { useItemTotals, useRemembered } from '../lib/hooks'
import { byOrder, endOf } from '../lib/places'
import { useStore } from '../lib/store'
import { dayOf, formatDayInline, formatDuration } from '../lib/time'
import type { Section, Subsection } from '../lib/types'
import { RestoreButton } from './Archiving'
import { DueDate, ItemRow } from './ItemRow'
import { AddForm, DragHandle, Empty } from './ui'

/** A section's own items, or a subsection's: the list, a form to add one, and the archived ones. */
export function ItemList({ section, subsection, now }: { section: Section; subsection?: Subsection; now: number }) {
  const { data, add, reorder } = useStore()
  const totals = useItemTotals(now)
  const [ordering, setOrdering] = useState(false)
  const placeId = subsection?.id ?? section.id
  const [showArchived, setShowArchived] = useRemembered(`show-archived-${placeId}`)
  const today = dayOf(now)
  // Nothing can be added to or restored into something that's archived itself.
  const closed = Boolean(section.archived_at || subsection?.archived_at)

  const here = Object.values(data.items).filter((i) => !i.general && i.section_id === section.id && i.subsection_id === (subsection?.id ?? null))
  const list = here.filter((i) => !i.archived_at).sort(byOrder)
  const { row, handle } = useDragOrder(list.map((i) => i.id), (ids) => reorder('items', ids))
  const newestFirst = (a: { archived_at: string | null }, b: { archived_at: string | null }) => Date.parse(b.archived_at!) - Date.parse(a.archived_at!)
  const archived = here.filter((i) => i.archived_at).sort(newestFirst)
  const archivedSubsections = subsection ? []
    : Object.values(data.subsections).filter((s) => s.section_id === section.id && s.archived_at).sort(newestFirst)
  const archivedCount = archived.length + archivedSubsections.length
  const when = (at: string) => `Archived ${formatDayInline(dayOf(Date.parse(at)), today)}`

  return (
    <div className="space-y-5">
      <section>
        <div className="mb-2 flex min-h-10 items-center justify-between">
          <h2 className="text-sm font-medium text-muted">Items</h2>
          {list.length > 1 && !closed && (
            <button className="btn btn-quiet" onClick={() => setOrdering(!ordering)}>{ordering ? 'Done' : 'Reorder'}</button>
          )}
        </div>
        {list.length ? (
          <ul className="panel">{list.map((i) => (
            <ItemRow key={i.id} item={i} row={row(i.id)}
              detail={<>{formatDuration(totals[i.id] ?? 0)}{i.due_date && <> · <DueDate date={i.due_date} today={today} /></>}</>}
              extra={ordering && <DragHandle name={i.name} {...handle(i.id)} />} />
          ))}</ul>
        ) : <Empty>{closed ? 'No items here.' : 'No items yet. Add the first one below.'}</Empty>}
      </section>

      {!closed && <AddForm key={placeId} label="New item" onAdd={(name) =>
        add('items', { section_id: section.id, subsection_id: subsection?.id ?? null, name, sort_order: endOf(list) })} />}

      {archivedCount > 0 && (
        <section>
          <button className="btn btn-quiet" aria-expanded={showArchived} onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? 'Hide' : 'Show'} archived ({archivedCount})
          </button>
          {showArchived && (
            <ul className="panel mt-3">
              {archivedSubsections.map((s) => (
                <li key={s.id} className="flex items-center gap-2 border-b border-line py-2 pr-3 pl-4 last:border-0">
                  <Link to={`/subsection/${s.id}`} className="min-w-0 flex-1 py-1">
                    <span className="block font-medium break-words">{s.name}</span>
                    <span className="block text-sm break-words text-muted">Subsection · {when(s.archived_at!)}</span>
                  </Link>
                  {!closed && <RestoreButton table="subsections" id={s.id} name={s.name} />}
                </li>
              ))}
              {archived.map((i) => (
                <ItemRow key={i.id} item={i} detail={`${formatDuration(totals[i.id] ?? 0)} · ${when(i.archived_at!)}`}
                  extra={!closed && <RestoreButton table="items" id={i.id} name={i.name} />} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
