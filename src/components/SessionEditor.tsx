import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useStore } from '../lib/store'
import { fromInput, toInput } from '../lib/time'
import type { Session } from '../lib/types'
import { Icon } from './Icon'

/** The field's text, plus the exact moment it stands for (null if incomplete). */
type Moment = { text: string; ms: number | null }
const exact = (ms: number): Moment => ({ text: toInput(ms), ms })
const typed = (text: string): Moment => ({ text, ms: fromInput(text) })

const splitTotal = (start: Moment, stop: Moment) => {
  if (start.ms === null || stop.ms === null) return null
  const minutes = Math.max(0, Math.floor((stop.ms - start.ms) / 60_000))
  return { h: String(Math.floor(minutes / 60)), m: String(minutes % 60) }
}

export function SessionEditor({ session, onClose }: { session: Session; onClose: () => void }) {
  const { sections, items, subtasks, data, update, remove } = useStore()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])

  // What the session looked like when opened. Only fields changed from this are saved.
  const [original] = useState(session)
  const isRunning = !session.ended_at
  const [start, setStart] = useState(() => exact(Date.parse(original.started_at)))
  const [stop, setStop] = useState(() => exact(Date.parse(original.ended_at ?? original.started_at)))
  const [total, setTotal] = useState(() => splitTotal(start, stop)!)
  const [itemId, setItemId] = useState(original.item_id)
  const [subtaskId, setSubtaskId] = useState(original.subtask_id ?? '')
  const [note, setNote] = useState(original.note)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)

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
    if (start.ms !== null && minutes >= 0) setStop(exact(start.ms + minutes * 60_000))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const values: Partial<Session> = {}
    if (start.ms === null) return setError('Enter a full start date and time.')
    if (start.ms !== Date.parse(original.started_at)) values.started_at = new Date(start.ms).toISOString()
    if (isRunning) {
      if (values.started_at && start.ms > Date.now()) return setError("The start can't be in the future.")
    } else {
      if (stop.ms === null) return setError('Enter a full stop date and time.')
      const stopChanged = !original.ended_at || stop.ms !== Date.parse(original.ended_at)
      if (stop.ms < start.ms) return setError('The stop has to be after the start.')
      if (stopChanged && stop.ms > Date.now()) return setError("The stop can't be in the future.")
      if (stopChanged) values.ended_at = new Date(stop.ms).toISOString()
    }
    if (itemId !== original.item_id) values.item_id = itemId
    if ((subtaskId || null) !== original.subtask_id) values.subtask_id = subtaskId || null
    if (note !== original.note) values.note = note
    if (Object.keys(values).length === 0) return onClose()
    setBusy(true)
    const saved = await update('sessions', session.id, values)
    setBusy(false)
    if (saved) onClose()
    else setError("That didn't save. Check your connection and try again.")
  }

  const itemSubtasks = subtasks.filter((s) => s.item_id === itemId)
  const known = items.some((i) => i.id === itemId)

  return (
    <dialog ref={dialog} onClose={onClose} aria-label="Edit session"
      onClick={(e) => { if (e.target === dialog.current) onClose() }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-line bg-panel text-text backdrop:bg-black/60">
      <form onSubmit={submit} className="space-y-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Edit session</h2>
          <button type="button" className="icon-btn -mr-2" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>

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
            {!known && <option value={itemId}>{data.items[itemId]?.name}</option>}
            {sections.map((section) => {
              const options = items.filter((i) => i.section_id === section.id)
              return options.length > 0 && (
                <optgroup key={section.id} label={section.name}>
                  {options.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </optgroup>
              )
            })}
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
        <label className="block text-sm"><span className="mb-1 block text-muted">Note</span>
          <textarea className="field" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>

        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-between gap-2">
          <button type="button" className="btn btn-quiet text-danger" disabled={busy} onClick={async () => {
            if (!confirming) return setConfirming(true)
            setBusy(true)
            if (await remove('sessions', session.id)) onClose()
            else setBusy(false)
          }}>{confirming ? 'Really delete?' : 'Delete'}</button>
          <button className="btn btn-primary" disabled={busy}>Save</button>
        </div>
      </form>
    </dialog>
  )
}
