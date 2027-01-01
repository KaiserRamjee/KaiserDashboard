import { useState, type FormEvent } from 'react'
import { byOrder, generalKey, itemName, parseGeneralKey, placeName, resolveKey } from '../lib/places'
import { statKey } from '../lib/stats'
import { useStore } from '../lib/store'
import { fromInput, toInput } from '../lib/time'
import type { Session } from '../lib/types'
import { readStats, StatFields, useStatText } from './StatFields'
import { DeleteButton, Dialog } from './ui'

/** The field's text, plus the exact moment it stands for (null if incomplete). */
type Moment = { text: string; ms: number | null }
const exact = (ms: number): Moment => ({ text: toInput(ms), ms })
const typed = (text: string): Moment => ({ text, ms: fromInput(text) })
const MINUTE = 60_000

const splitTotal = (start: Moment, stop: Moment) => {
  if (start.ms === null || stop.ms === null) return null
  const minutes = Math.max(0, Math.floor((stop.ms - start.ms) / MINUTE))
  return { h: String(Math.floor(minutes / 60)), m: String(minutes % 60) }
}

type Props = { onClose: () => void } & ({ session: Session; itemId?: never } | { session?: never; itemId: string })

/** Edits a session, or logs a new one on the given item, or on a key from generalKey. */
export function SessionEditor({ session, itemId: newItemId, onClose }: Props) {
  const { sections, items, subtasks, stats, data, itemFor, saveSession, remove } = useStore()

  // What the session looked like when opened. Only fields changed from this are saved.
  const [original] = useState(session ?? null)
  const isRunning = original !== null && !original.ended_at
  const [start, setStart] = useState(() => {
    if (original) return exact(Date.parse(original.started_at))
    return exact(Math.floor(Date.now() / MINUTE) * MINUTE - 60 * MINUTE)
  })
  const [stop, setStop] = useState(() =>
    original ? exact(Date.parse(original.ended_at ?? original.started_at)) : exact(start.ms! + 60 * MINUTE))
  const [total, setTotal] = useState(() => splitTotal(start, stop)!)
  const [chosen, setItemId] = useState(original?.item_id ?? newItemId!)
  const itemId = resolveKey(data.items, chosen)
  const [subtaskId, setSubtaskId] = useState(original?.subtask_id ?? '')
  const [note, setNote] = useState(original?.note ?? '')
  const [originalStats] = useState(useStatText(original?.id ?? null))
  const [statText, setStatText] = useState(originalStats)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const itemStats = stats.filter((d) => d.item_id === itemId)
  // Values that would be lost by moving to an item without the same stat.
  const lost = stats.filter((d) => itemId !== original?.item_id && d.item_id === original?.item_id
    && statText[statKey(d.name)]?.trim() && !itemStats.some((x) => statKey(x.name) === statKey(d.name)))

  function changeStart(text: string) {
    const next = typed(text)
    setStart(next)
    setTotal((t) => splitTotal(next, stop) ?? t)
  }
  function changeStop(text: string) {
    const next = typed(text)
    setStop(next)
    setTotal((t) => splitTotal(start, next) ?? t)
  }
  // Changing the total keeps the start and moves the stop.
  function changeTotal(next: { h: string; m: string }) {
    setTotal(next)
    const minutes = Number(next.h || 0) * 60 + Number(next.m || 0)
    if (start.ms !== null && minutes >= 0) setStop(exact(start.ms + minutes * MINUTE))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const values: Partial<Session> = {}
    if (start.ms === null) return setError('Enter a full start date and time.')
    if (!original || start.ms !== Date.parse(original.started_at)) values.started_at = new Date(start.ms).toISOString()
    if (isRunning) {
      if (values.started_at && start.ms > Date.now()) return setError("The start can't be in the future.")
    } else {
      if (stop.ms === null) return setError('Enter a full stop date and time.')
      const stopChanged = !original?.ended_at || stop.ms !== Date.parse(original.ended_at)
      if (stop.ms < start.ms || (!original && stop.ms === start.ms)) return setError('The stop has to be after the start.')
      if (stopChanged && stop.ms > Date.now()) return setError("The stop can't be in the future.")
      if (stopChanged) values.ended_at = new Date(stop.ms).toISOString()
    }
    if (itemId !== original?.item_id) values.item_id = itemId
    if ((subtaskId || null) !== (original?.subtask_id ?? null)) values.subtask_id = subtaskId || null
    if (note !== (original?.note ?? '')) values.note = note
    const statsChanged = values.item_id || itemStats.some((d) =>
      (statText[statKey(d.name)] ?? '') !== (originalStats[statKey(d.name)] ?? ''))
    if (Object.keys(values).length === 0 && !statsChanged) return onClose()

    setBusy(true)
    const id = values.item_id ? await itemFor(values.item_id) : null
    if (id) values.item_id = id
    const saved = (id || !values.item_id) && await saveSession(original?.id ?? null, values, statsChanged ? readStats(itemStats, statText) : null)
    setBusy(false)
    if (saved) onClose()
    else setError("That didn't save. Check your connection and try again.")
  }

  const itemSubtasks = subtasks.filter((s) => s.item_id === itemId)
  const places = sections.flatMap((s) => [
    { section_id: s.id, subsection_id: null },
    ...Object.values(data.subsections).filter((x) => x.section_id === s.id && !x.archived_at).sort(byOrder).map((x) => ({ section_id: s.id, subsection_id: x.id })),
  ])
  const general = Boolean(data.items[itemId]?.general || parseGeneralKey(itemId))
  const known = items.some((i) => i.id === itemId) || places.some((p) => generalKey(data.items, p) === itemId)

  return (
    <Dialog title={original ? 'Edit session' : 'Log time'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm"><span className="mb-1 block text-muted">Start (Eastern)</span>
          <input type="datetime-local" className="field" value={start.text} onChange={(e) => changeStart(e.target.value)} />
        </label>
        {isRunning ? <p className="text-sm text-muted">Still running. Stop it to edit the stop or total time.</p> : (
          <>
            <label className="block text-sm"><span className="mb-1 block text-muted">Stop (Eastern)</span>
              <input type="datetime-local" className="field" value={stop.text} onChange={(e) => changeStop(e.target.value)} />
            </label>
            <fieldset className="text-sm"><legend className="mb-1 text-muted">Total time</legend>
              <div className="flex items-center gap-2">
                <input type="number" inputMode="numeric" min={0} className="field" aria-label="Hours" value={total.h}
                  onChange={(e) => changeTotal({ ...total, h: e.target.value })} /> h
                <input type="number" inputMode="numeric" min={0} className="field" aria-label="Minutes" value={total.m}
                  onChange={(e) => changeTotal({ ...total, m: e.target.value })} /> m
              </div>
            </fieldset>
          </>
        )}

        <label className="block text-sm"><span className="mb-1 block text-muted">Item</span>
          <select className="field" value={itemId} onChange={(e) => { setItemId(e.target.value); setSubtaskId('') }}>
            {!known && <option value={itemId}>{itemName(data, data.items[itemId])}</option>}
            {places.map((place) => (
              <optgroup key={place.subsection_id ?? place.section_id} label={placeName(data, place)}>
                {/* The place is in the name too, since the closed menu doesn't show the group. */}
                <option value={generalKey(data.items, place)}>General · {placeName(data, place)}</option>
                {items.filter((i) => i.section_id === place.section_id && i.subsection_id === place.subsection_id)
                  .map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        {itemSubtasks.length > 0 && (
          <label className="block text-sm"><span className="mb-1 block text-muted">Subtask</span>
            <select className="field" value={subtaskId} onChange={(e) => setSubtaskId(e.target.value)}>
              <option value="">None</option>
              {itemSubtasks.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        )}
        <StatFields definitions={itemStats} text={statText} onChange={setStatText} />
        {lost.length > 0 && (
          <p className="text-sm text-danger">
            {general ? 'General time' : data.items[itemId]?.name} doesn't track {lost.map((d) => d.name).join(' or ')}, so saving removes that from this session.
          </p>
        )}
        <label className="block text-sm"><span className="mb-1 block text-muted">{general ? 'What was it?' : 'Note'}</span>
          <textarea className="field" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>

        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-between gap-2">
          {original ? <DeleteButton disabled={busy} onDelete={async () => {
            setBusy(true)
            if (await remove('sessions', original.id)) onClose()
            else setBusy(false)
          }} /> : <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>}
          <button className="btn btn-primary" disabled={busy}>Save</button>
        </div>
      </form>
    </Dialog>
  )
}
