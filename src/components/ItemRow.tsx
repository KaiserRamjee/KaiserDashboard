import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { RowProps } from '../lib/drag'
import { archivedAt } from '../lib/places'
import { useStore } from '../lib/store'
import { formatDayInline } from '../lib/time'
import type { Item } from '../lib/types'
import { TimerButton } from './ui'

export function DueDate({ date, today }: { date: string; today: string }) {
  const late = date < today
  return <span className={late ? 'text-danger' : undefined}>{late ? 'Was due' : 'Due'} {formatDayInline(date, today)}</span>
}

/** One item: its name, a line of detail, and a start button unless it's archived. */
export function ItemRow({ item, detail, extra, row }: { item: Item; detail: ReactNode; extra?: ReactNode; row?: RowProps }) {
  const { data } = useStore()
  return (
    <li className="flex items-center gap-2 border-b border-line py-2 pr-3 pl-4 last:border-0" {...row}>
      <Link to={`/item/${item.id}`} className="min-w-0 flex-1 py-1">
        <span className="block font-medium break-words">{item.name}</span>
        <span className="block text-sm break-words text-muted">{detail}</span>
      </Link>
      {extra}
      {!archivedAt(data, item) && <TimerButton itemId={item.id} name={item.name} />}
    </li>
  )
}
