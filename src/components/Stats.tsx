import { useState, type FormEvent } from 'react'
import { useAutosave } from '../lib/hooks'
import { formatStat } from '../lib/stats'
import { useStore } from '../lib/store'
import type { StatDefinition, StatMode } from '../lib/types'
import { DeleteButton } from './ui'

const MODES: Record<StatMode, string> = { sum: 'Adds up', latest: 'Latest value' }

function ModeSelect({ value, onChange, name }: { value: StatMode; onChange: (mode: StatMode) => void; name: string }) {
  return (
    <select className="field" aria-label={name} value={value} onChange={(e) => onChange(e.target.value as StatMode)}>
      {Object.entries(MODES).map(([mode, label]) => <option key={mode} value={mode}>{label}</option>)}
    </select>
  )
}

/** An item's custom stats: their current values, and a form to change them. */
export function Stats({ itemId }: { itemId: string }) {
  const { stats, statValues } = useStore()
  const [editing, setEditing] = useState(false)
  const list = stats.filter((d) => d.item_id === itemId)

  return (
    <section>
      <div className="flex min-h-10 items-center justify-between">
        <h2 className="text-sm font-medium text-muted">Stats</h2>
        <button className="btn btn-quiet" onClick={() => setEditing(!editing)}>
          {editing ? 'Done' : list.length ? 'Edit' : 'Add a stat'}
        </button>
      </div>
      {editing ? (
        <div className="mt-2 space-y-3">
          {list.map((d) => <EditStat key={d.id} stat={d} />)}
          <NewStat itemId={itemId} />
        </div>
      ) : list.length > 0 && (
        <dl className="panel mt-2 grid grid-cols-2 gap-4 p-4 sm:grid-cols-3">
          {list.map((d) => (
            <div key={d.id} className="min-w-0">
              <dt className="truncate text-sm text-muted">{d.name}{d.mode === 'latest' && ' (latest)'}</dt>
              <dd className="truncate text-xl font-semibold tabular-nums">{d.id in statValues ? formatStat(statValues[d.id], d.unit) : 'None yet'}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

function EditStat({ stat }: { stat: StatDefinition }) {
  const { data, update, remove } = useStore()
  const name = useAutosave(stat.name, (v) => update('stat_definitions', stat.id, { name: v.trim() }), true)
  const unit = useAutosave(stat.unit, (v) => update('stat_definitions', stat.id, { unit: v.trim() }))
  const count = Object.values(data.stat_entries).filter((e) => e.stat_id === stat.id).length
  return (
    <div className="panel grid grid-cols-2 gap-2 p-3 sm:grid-cols-[2fr_1fr_1.3fr_auto]">
      <input className="field" aria-label="Stat name" maxLength={100} {...name} />
      <input className="field" aria-label={`Unit for ${stat.name}`} placeholder="Unit" maxLength={30} {...unit} />
      <ModeSelect name={`How ${stat.name} is counted`} value={stat.mode} onChange={(mode) => update('stat_definitions', stat.id, { mode })} />
      <DeleteButton confirm={count ? `Delete ${count} ${count === 1 ? 'entry' : 'entries'}?` : undefined}
        onDelete={() => remove('stat_definitions', stat.id)} />
    </div>
  )
}

function NewStat({ itemId }: { itemId: string }) {
  const { add } = useStore()
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('')
  const [mode, setMode] = useState<StatMode>('sum')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    if (await add('stat_definitions', { item_id: itemId, name: name.trim(), unit: unit.trim(), mode })) {
      setName('')
      setUnit('')
      setMode('sum')
    }
    setBusy(false)
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-[2fr_1fr_1.3fr_auto]">
      <input className="field" aria-label="New stat name" placeholder="New stat, like Pages read" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
      <input className="field" aria-label="New stat unit" placeholder="Unit" maxLength={30} value={unit} onChange={(e) => setUnit(e.target.value)} />
      <ModeSelect name="How the new stat is counted" value={mode} onChange={setMode} />
      <button className="btn btn-quiet" disabled={!name.trim() || busy}>Add</button>
    </form>
  )
}
