import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { formatDay } from '../lib/time'
import type { Item } from '../lib/types'
import { TimerButton } from './ui'

export function DueDate({ date, today }: { date: string; today: string }) {
  const late = date < today
  return <span className={late ? 'text-danger' : undefined}>{late ? 'Was due' : 'Due'} {formatDay(date, today)}</span>
}

/** One item: its name, a line of detail, and a start button. */
export function ItemRow({ item, detail, extra }: { item: Item; detail: ReactNode; extra?: ReactNode }) {
  return (
    <li className="flex items-center gap-2 border-b border-line py-2 pr-3 pl-4 last:border-0">
      <Link to={`/item/${item.id}`} className="min-w-0 flex-1 py-1">
        <span className="block truncate font-medium">{item.name}</span>
        <span className="block truncate text-sm text-muted">{detail}</span>
      </Link>
      {extra}
      <TimerButton itemId={item.id} name={item.name} />
    </li>
  )
}
