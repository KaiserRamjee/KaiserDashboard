import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from '../lib/store'
import { Icon } from './Icon'

/** Starts the stopwatch, or stops it if this is what's running. */
export function TimerButton({ itemId, subtaskId = null, name }: { itemId: string; subtaskId?: string | null; name: string }) {
  const { running, startTimer, stopTimer } = useStore()
  const [busy, setBusy] = useState(false)
  const active = running?.item_id === itemId && (subtaskId === null || running.subtask_id === subtaskId)

  async function toggle() {
    setBusy(true)
    await (active ? stopTimer(running!.id) : startTimer(itemId, subtaskId))
    setBusy(false)
  }

  return (
    <button onClick={toggle} disabled={busy} aria-label={`${active ? 'Stop' : 'Start'} ${name}`}
      className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-50 ${
        active ? 'bg-accent text-white hover:bg-accent-hover' : 'bg-raised text-accent-text hover:bg-line'}`}>
      <Icon name={active ? 'stop' : 'play'} />
    </button>
  )
}

export function AddForm({ label, onAdd }: { label: string; onAdd: (name: string) => Promise<unknown> }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form className="flex gap-2" onSubmit={async (e) => {
      e.preventDefault()
      if (!name.trim() || busy) return
      setBusy(true)
      if (await onAdd(name.trim())) setName('')
      setBusy(false)
    }}>
      <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={label} aria-label={label} maxLength={200} />
      <button className="btn btn-quiet" disabled={!name.trim() || busy}>Add</button>
    </form>
  )
}

/** Up and down buttons. They work the same with a mouse, a thumb, or a keyboard. */
export function MoveButtons({ ids, id, name, onMove }: { ids: string[]; id: string; name: string; onMove: (ids: string[]) => void }) {
  const at = ids.indexOf(id)
  const move = (to: number) => {
    const next = ids.filter((x) => x !== id)
    next.splice(to, 0, id)
    onMove(next)
  }
  return (
    <span className="flex">
      <button className="icon-btn" disabled={at <= 0} onClick={() => move(at - 1)} aria-label={`Move ${name} up`}><Icon name="up" /></button>
      <button className="icon-btn" disabled={at === ids.length - 1} onClick={() => move(at + 1)} aria-label={`Move ${name} down`}><Icon name="down" /></button>
    </span>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="panel px-4 py-6 text-sm text-muted">{children}</p>
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  return (
    <dialog ref={dialog} onClose={onClose} aria-label={title}
      onMouseDown={(e) => { if (e.target === dialog.current) onClose() }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-line bg-panel text-text backdrop:bg-black/60">
      <div className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" className="icon-btn -mr-2" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

/** Asks for a second click before doing something that can't be undone. */
export function DeleteButton({ onDelete, confirm = 'Really delete?', disabled }: { onDelete: () => void; confirm?: string; disabled?: boolean }) {
  const [asking, setAsking] = useState(false)
  return (
    <button type="button" className="btn btn-quiet text-danger" disabled={disabled} onBlur={() => setAsking(false)}
      onClick={() => (asking ? onDelete() : setAsking(true))}>{asking ? confirm : 'Delete'}</button>
  )
}
