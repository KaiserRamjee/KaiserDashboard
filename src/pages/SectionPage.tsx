import { useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { DueDate, ItemRow } from '../components/ItemRow'
import { AddForm, Empty, MoveButtons } from '../components/ui'
import { useNow } from '../lib/hooks'
import { useStore } from '../lib/store'
import { dayOf, duration, formatDuration } from '../lib/time'
import { NotFound } from './NotFound'

export function SectionPage() {
  const { id = '' } = useParams()
  const { data, items, sessions, running, add, reorder } = useStore()
  const now = useNow(Boolean(running))
  const [ordering, setOrdering] = useState(false)
  const totals = useMemo(() => {
    const map: Record<string, number> = {}
    for (const s of sessions) map[s.item_id] = (map[s.item_id] ?? 0) + duration(s, now)
    return map
  }, [sessions, now])

  const section = data.sections[id]
  if (!section) return <NotFound />
  const list = items.filter((i) => i.section_id === id)
  const ids = list.map((i) => i.id)
  const today = dayOf(now)

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-4">
        <h1 className="min-w-0 text-2xl font-semibold break-words">{section.name}</h1>
        {list.length > 1 && (
          <button className="btn btn-quiet" onClick={() => setOrdering(!ordering)}>{ordering ? 'Done' : 'Reorder'}</button>
        )}
      </header>
      {list.length ? (
        <ul className="panel">{list.map((i) => (
          <ItemRow key={i.id} item={i}
            detail={<>{formatDuration(totals[i.id] ?? 0)}{i.due_date && <> · <DueDate date={i.due_date} today={today} /></>}</>}
            extra={ordering && <MoveButtons ids={ids} id={i.id} name={i.name} onMove={(next) => reorder('items', next)} />} />
        ))}</ul>
      ) : <Empty>No items yet. Add the first one below.</Empty>}
      <AddForm key={id} label="New item" onAdd={(name) =>
        add('items', { section_id: id, name, sort_order: Math.max(0, ...list.map((i) => i.sort_order)) + 1 })} />
    </div>
  )
}
