import { useState, type FormEvent } from 'react'
import { useStore } from '../lib/store'
import { Dialog } from './ui'

/** Changes how long Pomodoro work and breaks are. */
export function LengthsDialog({ onClose }: { onClose: () => void }) {
  const { lengths, saveLengths } = useStore()
  const [focus, setFocus] = useState(String(lengths.focus))
  const [rest, setRest] = useState(String(lengths.rest))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const saved = await saveLengths({ focus: Number(focus), rest: Number(rest) })
    setBusy(false)
    if (saved) onClose()
    else setError("That didn't save. Check your connection and try again.")
  }

  const field = (label: string, value: string, onChange: (value: string) => void) => (
    <label className="block text-sm"><span className="mb-1 block text-muted">{label}</span>
      <input type="number" inputMode="numeric" min={1} max={600} step={1} required className="field"
        value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )

  return (
    <Dialog title="Pomodoro lengths" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {field('Work (minutes)', focus, setFocus)}
          {field('Break (minutes)', rest, setRest)}
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>Save</button>
        </div>
      </form>
    </Dialog>
  )
}
