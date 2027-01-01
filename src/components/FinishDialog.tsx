import { useEffect, useRef, useState, type FormEvent } from 'react'
import { itemName } from '../lib/places'
import { useStore } from '../lib/store'
import { duration, formatDuration } from '../lib/time'
import type { Session } from '../lib/types'
import { readStats, StatFields, useStatText } from './StatFields'
import { Dialog } from './ui'

/** Opens when a stopwatch stops on an item with stats, or on general time to ask what it was. The time is already saved by then. */
export function FinishDialog() {
  const { finishing, data } = useStore()
  const session = finishing ? data.sessions[finishing] : null
  return session ? <FinishForm key={session.id} session={session} /> : null
}

function FinishForm({ session }: { session: Session }) {
  const { data, stats, setFinishing, saveSession } = useStore()
  const definitions = stats.filter((d) => d.item_id === session.item_id)
  const [text, setText] = useState(useStatText(session.id))
  const [note, setNote] = useState(session.note)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const close = () => setFinishing(null)
  const item = data.items[session.item_id]
  // The note is the only thing general time asks for, so it's ready to type in.
  const what = useRef<HTMLInputElement>(null)
  useEffect(() => { what.current?.focus() }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const saved = await saveSession(session.id, note === session.note ? {} : { note }, readStats(definitions, text))
    setBusy(false)
    if (saved) close()
    else setError("That didn't save. Check your connection and try again.")
  }

  return (
    <Dialog title="Time saved" onClose={close}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">{itemName(data, item)} · {formatDuration(duration(session, Date.now()))}</p>
        <StatFields definitions={definitions} text={text} onChange={setText} />
        {item?.general ? (
          <label className="block text-sm"><span className="mb-1 block text-muted">What was it?</span>
            <input ref={what} className="field" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        ) : (
          <label className="block text-sm"><span className="mb-1 block text-muted">Note</span>
            <textarea className="field" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-quiet" onClick={close}>Skip</button>
          <button className="btn btn-primary" disabled={busy}>Save</button>
        </div>
      </form>
    </Dialog>
  )
}
