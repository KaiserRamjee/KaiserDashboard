import { useState, type FormEvent } from 'react'
import { useStore } from '../lib/store'
import { formatDayInline, formatDuration, formatTimeOfDay } from '../lib/time'
import { Dialog } from './ui'

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** Changes the wake and sleep time for one day, or the usual ones when day is null. */
export function HoursDialog({ day, today, onClose }: { day: string | null; today: string; onClose: () => void }) {
  const { hours, saveHours, remove } = useStore()
  const override = day ? hours.override(day) : undefined
  const [wake, setWake] = useState((override ?? hours.usual).wake)
  const [sleep, setSleep] = useState((override ?? hours.usual).sleep)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const complete = wake !== '' && sleep !== ''
  const length = complete ? (minutes(sleep) - minutes(wake) + 1440) % 1440 : 0

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!complete) return setError('Enter both times.')
    if (!length) return setError("The two times can't be the same.")
    setBusy(true)
    const saved = await saveHours(day, { wake, sleep })
    setBusy(false)
    if (saved) onClose()
    else setError("That didn't save. Check your connection and try again.")
  }

  return (
    <Dialog title={day ? `Hours for ${formatDayInline(day, today)}` : 'Usual hours'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm"><span className="mb-1 block text-muted">Wake up</span>
            <input type="time" className="field" value={wake} onChange={(e) => setWake(e.target.value)} />
          </label>
          <label className="block text-sm"><span className="mb-1 block text-muted">Go to sleep</span>
            <input type="time" className="field" value={sleep} onChange={(e) => setSleep(e.target.value)} />
          </label>
        </div>
        <p className="text-sm text-muted">
          {length > 0 && `${formatDuration(length * 60_000)} awake${sleep < wake ? `, until ${formatTimeOfDay(sleep)} the next day` : ''}. `}
          {!day && 'This applies to every day without its own hours, including past days.'}
        </p>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          {override && <button type="button" className="btn btn-quiet mr-auto" disabled={busy} onClick={async () => {
            setBusy(true)
            if (await remove('day_overrides', override.id)) onClose()
            else setBusy(false)
          }}>Use usual hours</button>}
          <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>Save</button>
        </div>
      </form>
    </Dialog>
  )
}
