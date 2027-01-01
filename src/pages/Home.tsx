import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Calendar } from '../components/Calendar'
import { ItemRow, DueDate } from '../components/ItemRow'
import { LogTimeButton } from '../components/LogTimeButton'
import { Sessions } from '../components/Sessions'
import { DragHandle, Empty } from '../components/ui'
import { Upcoming } from '../components/Upcoming'
import { Week } from '../components/Week'
import { logByDay } from '../lib/days'
import { useDragOrder } from '../lib/drag'
import { BLOCKS, useHomeOrder, type Block } from '../lib/homeOrder'
import { useNow } from '../lib/hooks'
import { generalKey, placeName } from '../lib/places'
import { useStore } from '../lib/store'
import { addDays, dayOf, durationOnDay, formatDuration } from '../lib/time'

const DUE_SOON_DAYS = 14
const RECENT_COUNT = 6

export function Home() {
  const { sections, items, subtasks, sessions, data, running } = useStore()
  const now = useNow(Boolean(running))
  const today = dayOf(now)
  const [order, setOrder] = useHomeOrder()
  const [arranging, setArranging] = useState(false)

  const todays = sessions.filter((s) => durationOnDay(s, today, now) > 0 || !s.ended_at)
  const total = todays.reduce((sum, s) => sum + durationOnDay(s, today, now), 0)
  const sectionToday: Record<string, number> = {}
  for (const s of todays) {
    const id = data.items[s.item_id]?.section_id
    if (id) sectionToday[id] = (sectionToday[id] ?? 0) + durationOnDay(s, today, now)
  }

  // What's left in each section: its items plus their unchecked subtasks.
  const active = new Map(items.map((i) => [i.id, i]))
  const toDo: Record<string, number> = {}
  for (const i of [...items, ...subtasks.filter((s) => !s.done).map((s) => active.get(s.item_id))]) {
    if (i) toDo[i.section_id] = (toDo[i.section_id] ?? 0) + 1
  }

  const horizon = addDays(today, DUE_SOON_DAYS)
  const due = items
    .filter((i) => i.due_date && i.due_date <= horizon)
    .sort((a, b) => a.due_date!.localeCompare(b.due_date!))

  const recentIds = [...new Set(sessions.map((s) => s.item_id))].filter((id) => active.has(id)).slice(0, RECENT_COUNT)

  // Anything with nothing to show is left out, and its place on the page closes up.
  const blocks: Record<Block, ReactNode> = {
    sections: sections.length > 0 && (
      <nav aria-labelledby="home-sections">
        <h2 id="home-sections" className="heading">Sections</h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{sections.map((s) => {
          const count = toDo[s.id] ?? 0
          const time = sectionToday[s.id] ?? 0
          return (
            <li key={s.id}>
              <Link to={`/section/${s.id}`} className="panel block px-3.5 py-2.5 text-sm hover:bg-raised">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{s.name}</span>
                  {count > 0 && <span className="text-muted tabular-nums"><span className="sr-only">, to do: </span>{count}</span>}
                </span>
                <span className={`block tabular-nums ${time ? 'text-accent-text' : 'text-muted'}`}>{formatDuration(time)} today</span>
              </Link>
            </li>
          )
        })}</ul>
      </nav>
    ),
    sessions: todays.length > 0 && (
      <section>
        <h2 className="heading">Today's sessions</h2>
        <Sessions sessions={todays} now={now} showItem onDay={today} />
      </section>
    ),
    upcoming: <Upcoming />,
    calendar: <Week />,
    due: (
      <section>
        <h2 className="heading">Due soon</h2>
        {due.length ? (
          <ul className="panel">{due.map((i) => (
            <ItemRow key={i.id} item={i} detail={<><DueDate date={i.due_date!} today={today} /> · {placeName(data, i)}</>} />
          ))}</ul>
        ) : <Empty>Nothing due in the next two weeks.</Empty>}
      </section>
    ),
    recent: (
      <section>
        <h2 className="heading">Recent</h2>
        {recentIds.length ? (
          <ul className="panel">{recentIds.map((id) => (
            <ItemRow key={id} item={active.get(id)!} detail={placeName(data, active.get(id))} />
          ))}</ul>
        ) : <Empty>Open a section, add an item, and press start. It will show up here.</Empty>}
      </section>
    ),
    year: <HomeCalendar />,
  }
  // These two are short, so they share a row on a computer when they're next to each other.
  const paired = Math.abs(order.indexOf('due') - order.indexOf('recent')) === 1

  return (
    <div className="space-y-8">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-sm font-medium text-muted">Logged today</h1>
          <p className="text-4xl font-semibold tabular-nums">{formatDuration(total)}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button className="btn btn-quiet" onClick={() => setArranging(!arranging)}>{arranging ? 'Done' : 'Rearrange'}</button>
          {sections.length > 0 && !arranging && (
            <LogTimeButton itemId={recentIds[0] ?? items[0]?.id ?? generalKey(data.items, { section_id: sections[0].id, subsection_id: null })} />
          )}
        </div>
      </header>

      {arranging ? <Arrange order={order} onChange={setOrder} /> : (
        <div className="grid gap-8 lg:grid-cols-2">{order.map((b) => (
          <div key={b} data-block={b} className={`min-w-0 empty:hidden ${paired && (b === 'due' || b === 'recent') ? '' : 'lg:col-span-2'}`}>{blocks[b]}</div>
        ))}</div>
      )}
    </div>
  )
}

/** Home as a short list of names, since the real blocks are too tall to drag around. */
function Arrange({ order, onChange }: { order: Block[]; onChange: (order: string[]) => void }) {
  const { row, handle } = useDragOrder(order, onChange)
  return (
    <section>
      <h2 className="heading">Drag these into the order you want</h2>
      <ul className="panel">{order.map((b) => (
        <li key={b} className="flex items-center justify-between border-b border-line py-2 pr-3 pl-4 last:border-0" {...row(b)}>
          <span className="font-medium">{BLOCKS[b]}</span>
          <DragHandle name={BLOCKS[b]} {...handle(b)} />
        </li>
      ))}</ul>
    </section>
  )
}

/** Separate from Home so it isn't redrawn every second while the stopwatch runs. */
function HomeCalendar() {
  const { sessions, data } = useStore()
  const navigate = useNavigate()
  const now = useNow(false)
  const log = useMemo(() => logByDay(sessions, data.items, now), [sessions, data.items, now])
  return (
    <section>
      <h2 className="heading">Last 12 months</h2>
      <Calendar log={log} today={dayOf(now)} selected={null} onSelect={(day) => navigate(`/stats?range=day&date=${day}`)} />
    </section>
  )
}
