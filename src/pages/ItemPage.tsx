import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { ArchiveButton, ArchivedNotice } from '../components/Archiving'
import { Icon } from '../components/Icon'
import { PlaceSelect } from '../components/PlaceSelect'
import { LogTimeButton } from '../components/LogTimeButton'
import { Sessions } from '../components/Sessions'
import { Stats } from '../components/Stats'
import { AddForm, DeleteButton, DragHandle, Empty, TimerButton } from '../components/ui'
import { useDragOrder } from '../lib/drag'
import { useAutosave, useNow } from '../lib/hooks'
import { cleanUrl } from '../lib/links'
import { archivedAt } from '../lib/places'
import { useStore } from '../lib/store'
import { dayOf, duration, formatDuration } from '../lib/time'
import type { Item, Subtask } from '../lib/types'
import { NotFound } from './NotFound'

export function ItemPage() {
  const { id = '' } = useParams()
  const item = useStore().data.items[id]
  // General time doesn't have a page of its own. It's on its section's or subsection's.
  if (item?.general) return <Navigate to={item.subsection_id ? `/subsection/${item.subsection_id}` : `/section/${item.section_id}`} replace />
  // The key resets every field when moving between items.
  return item ? <ItemDetail key={id} item={item} /> : <NotFound />
}

function ItemDetail({ item }: { item: Item }) {
  const { data, sessions, running, update, remove } = useStore()
  const navigate = useNavigate()
  const now = useNow(Boolean(running))
  const mine = sessions.filter((s) => s.item_id === item.id)
  const total = mine.reduce((sum, s) => sum + duration(s, now), 0)
  const section = data.sections[item.section_id]
  const subsection = item.subsection_id ? data.subsections[item.subsection_id] : undefined
  const archived = Boolean(archivedAt(data, item))
  const today = dayOf(now)
  const name = useAutosave(item.name, (v) => update('items', item.id, { name: v.trim() }), true)
  const notes = useAutosave(item.notes, (v) => update('items', item.id, { notes: v }))
  const due = useAutosave(item.due_date ?? '', (v) => update('items', item.id, { due_date: v || null }))

  return (
    <div className="space-y-8">
      <header>
        <nav aria-label="Where this is" className="text-sm text-muted">
          <Link to={`/section/${item.section_id}`} className="hover:text-text">{section?.name}</Link>
          {subsection && <> › <Link to={`/subsection/${subsection.id}`} className="hover:text-text">{subsection.name}</Link></>}
        </nav>
        <div className="flex items-center gap-3">
          <input aria-label="Item name" maxLength={200} {...name}
            className="-mx-2 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-2xl font-semibold hover:border-line focus:border-line" />
          {!archived && <TimerButton itemId={item.id} name={item.name} />}
        </div>
        <div className="my-2 flex min-h-10 items-center justify-between gap-4">
          <p className="text-sm text-muted">{formatDuration(total)} total</p>
          {/* Only archived items can be deleted, so it can't happen by accident. */}
          {!archived ? <ArchiveButton table="items" id={item.id} />
            : <DeleteButton confirm={total ? `Delete it and ${formatDuration(total)} of time?` : undefined} onDelete={async () => {
              if (await remove('items', item.id)) {
                navigate(subsection ? `/subsection/${subsection.id}` : `/section/${item.section_id}`, { replace: true })
              }
            }} />}
        </div>
        {section?.archived_at ? <ArchivedNotice table="sections" row={section} today={today} />
          : subsection?.archived_at ? <ArchivedNotice table="subsections" row={subsection} today={today} />
          : item.archived_at && <ArchivedNotice table="items" row={item} today={today} />}
      </header>

      <Subtasks item={item} archived={archived} />
      <Stats itemId={item.id} />

      <section className="space-y-4">
        <div className="flex flex-wrap gap-4">
          <label className="block"><span className="heading block">Due date</span>
            <input type="date" className="field max-w-48" {...due} />
          </label>
          <label className="block min-w-48 flex-1"><span className="heading block">Section</span>
            <PlaceSelect item={item} />
          </label>
        </div>
        <label className="block"><span className="heading block">Notes</span>
          <textarea rows={5} className="field field-sizing-content min-h-32" placeholder="Saves as you type" {...notes} />
        </label>
        <Links item={item} />
      </section>

      <section>
        <div className="mb-2 flex min-h-10 items-center justify-between">
          <h2 className="text-sm font-medium text-muted">Sessions</h2>
          {!archived && <LogTimeButton itemId={item.id} />}
        </div>
        {mine.length ? <Sessions sessions={mine} now={now} /> : <Empty>No time logged yet.</Empty>}
      </section>
    </div>
  )
}

function Subtasks({ item, archived }: { item: Item; archived: boolean }) {
  const { subtasks, add, reorder } = useStore()
  const [editing, setEditing] = useState(false)
  const list = subtasks.filter((s) => s.item_id === item.id)
  const { row, handle } = useDragOrder(list.map((s) => s.id), (ids) => reorder('subtasks', ids))
  return (
    <section>
      <div className="flex min-h-10 items-center justify-between">
        <h2 className="text-sm font-medium text-muted">Subtasks</h2>
        {list.length > 0 && <button className="btn btn-quiet" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>}
      </div>
      {list.length > 0 && <ul className="panel my-2">{list.map((s) => (
        <li key={s.id} className="flex items-center gap-2 border-b border-line py-1.5 pr-3 pl-4 last:border-0" {...row(s.id)}>
          {editing ? <SubtaskEdit subtask={s} handle={<DragHandle name={s.name} {...handle(s.id)} />} /> : <SubtaskView subtask={s} archived={archived} />}
        </li>
      ))}</ul>}
      <AddForm label="New subtask" onAdd={(name) =>
        add('subtasks', { item_id: item.id, name, sort_order: Math.max(0, ...list.map((s) => s.sort_order)) + 1 })} />
    </section>
  )
}

function SubtaskView({ subtask, archived }: { subtask: Subtask; archived: boolean }) {
  const { update } = useStore()
  return (
    <>
      <label className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-3">
        <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={subtask.done}
          onChange={(e) => update('subtasks', subtask.id, { done: e.target.checked })} />
        <span className={`min-w-0 break-words ${subtask.done ? 'text-muted line-through' : ''}`}>{subtask.name}</span>
      </label>
      {!archived && <TimerButton itemId={subtask.item_id} subtaskId={subtask.id} name={subtask.name} />}
    </>
  )
}

function SubtaskEdit({ subtask, handle }: { subtask: Subtask; handle: ReactNode }) {
  const { update, remove } = useStore()
  const name = useAutosave(subtask.name, (v) => update('subtasks', subtask.id, { name: v.trim() }), true)
  return (
    <>
      <input className="field" aria-label="Subtask name" maxLength={200} {...name} />
      {handle}
      <button className="icon-btn" aria-label={`Delete ${subtask.name}`} onClick={() => remove('subtasks', subtask.id)}><Icon name="close" /></button>
    </>
  )
}

function Links({ item }: { item: Item }) {
  const { update } = useStore()
  const [url, setUrl] = useState('')
  const [label, setLabel] = useState('')
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = cleanUrl(url)
    if (!clean) return setError('Enter a web address, like example.com.')
    setError('')
    if (await update('items', item.id, { links: [...item.links, { url: clean, label: label.trim() }] })) {
      setUrl('')
      setLabel('')
    }
  }

  return (
    <div>
      <h2 className="heading">Links</h2>
      {item.links.length > 0 && <ul className="panel mb-2">{item.links.map((link, i) => (
        <li key={i} className="flex items-center gap-2 border-b border-line py-1 pr-2 pl-4 last:border-0">
          <a href={cleanUrl(link.url) ?? undefined} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm text-accent-text hover:underline">
            {link.label || link.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
          </a>
          <button className="icon-btn" aria-label={`Remove link ${link.label || link.url}`}
            onClick={() => update('items', item.id, { links: item.links.filter((_, n) => n !== i) })}><Icon name="close" /></button>
        </li>
      ))}</ul>}
      <form onSubmit={submit} className="flex flex-wrap gap-2 sm:flex-nowrap">
        <input className="field sm:flex-1" inputMode="url" placeholder="Web address" aria-label="Web address" value={url} onChange={(e) => setUrl(e.target.value)} />
        <input className="field flex-1" placeholder="Name (optional)" aria-label="Link name" value={label} onChange={(e) => setLabel(e.target.value)} />
        <button className="btn btn-quiet" disabled={!url.trim()}>Add</button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  )
}
