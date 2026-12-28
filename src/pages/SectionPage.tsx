import { useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { ArchiveButton, ArchivedNotice, RestoreButton } from '../components/Archiving'
import { DueDate, ItemRow } from '../components/ItemRow'
import { AddForm, Empty, MoveButtons } from '../components/ui'
import { useNow, useRemembered } from '../lib/hooks'
import { useStore } from '../lib/store'
import { dayOf, duration, formatDayInline, formatDuration } from '../lib/time'
import { NotFound } from './NotFound'

export function SectionPage() {
  const { id = '' } = useParams()
  const { data, sessions, running, add, reorder } = useStore()
  const now = useNow(Boolean(running))
  const [ordering, setOrdering] = useState(false)
  const [showArchived, setShowArchived] = useRemembered(`show-archived-${id}`)
  const totals = useMemo(() => {
    const map: Record<string, number> = {}
    for (const s of sessions) map[s.item_id] = (map[s.item_id] ?? 0) + duration(s, now)
    return map
  }, [sessions, now])

  const section = data.sections[id]
  if (!section) return <NotFound />
  const list = Object.values(data.items)
    .filter((i) => i.section_id === id && !i.archived_at)
    .sort((a, b) => a.sort_order - b.sort_order || Date.parse(a.created_at) - Date.parse(b.created_at))
  const archived = Object.values(data.items)
    .filter((i) => i.section_id === id && i.archived_at)
    .sort((a, b) => Date.parse(b.archived_at!) - Date.parse(a.archived_at!))
  const ids = list.map((i) => i.id)
  const today = dayOf(now)

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-4">
        <h1 className="min-w-0 text-2xl font-semibold break-words">{section.name}</h1>
        {!section.archived_at && (
          <span className="flex shrink-0 gap-2">
            {list.length > 1 && (
              <button className="btn btn-quiet" onClick={() => setOrdering(!ordering)}>{ordering ? 'Done' : 'Reorder'}</button>
            )}
            <ArchiveButton table="sections" id={id} />
          </span>
        )}
      </header>
      {section.archived_at && <ArchivedNotice table="sections" row={section} today={today} />}
      {list.length ? (
        <ul className="panel">{list.map((i) => (
          <ItemRow key={i.id} item={i}
            detail={<>{formatDuration(totals[i.id] ?? 0)}{i.due_date && <> · <DueDate date={i.due_date} today={today} /></>}</>}
            extra={ordering && <MoveButtons ids={ids} id={i.id} name={i.name} onMove={(next) => reorder('items', next)} />} />
        ))}</ul>
      ) : <Empty>{section.archived_at ? 'No items in this section.' : 'No items yet. Add the first one below.'}</Empty>}
      {!section.archived_at && <AddForm key={id} label="New item" onAdd={(name) =>
        add('items', { section_id: id, name, sort_order: Math.max(0, ...list.map((i) => i.sort_order)) + 1 })} />}

      {archived.length > 0 && (
        <section>
          <button className="btn btn-quiet" aria-expanded={showArchived} onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? 'Hide' : 'Show'} archived ({archived.length})
          </button>
          {showArchived && (
            <ul className="panel mt-3">{archived.map((i) => (
              <ItemRow key={i.id} item={i}
                detail={`${formatDuration(totals[i.id] ?? 0)} · Archived ${formatDayInline(dayOf(Date.parse(i.archived_at!)), today)}`}
                extra={!section.archived_at && <RestoreButton table="items" id={i.id} name={i.name} />} />
            ))}</ul>
          )}
        </section>
      )}
    </div>
  )
}
