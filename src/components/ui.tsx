import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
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

/** A page's title, edited in place. It wraps, so a long name shows in full. */
export function TitleField({ label, value, onChange, onBlur }: {
  label: string; value: string; onChange: (e: { target: { value: string } }) => void; onBlur: () => void
}) {
  const same = 'col-start-1 row-start-1 min-w-0 rounded-lg border border-transparent px-2 py-1 text-2xl font-semibold break-words whitespace-pre-wrap'
  return (
    <div className="-mx-2 grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)]">
      {/* A hidden copy of the text, which makes the box as tall as the name needs. */}
      <div aria-hidden="true" className={`invisible ${same}`}>{value}{'\u200b'}</div>
      <textarea aria-label={label} rows={1} maxLength={200} value={value} onBlur={onBlur}
        // A name is one line of text, however many it wraps to.
        onChange={(e) => onChange({ target: { value: e.target.value.replace(/[\r\n]+/g, ' ') } })}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
          e.preventDefault()
          e.currentTarget.blur()
        }}
        className={`resize-none overflow-hidden bg-transparent hover:border-line focus:border-line ${same}`} />
    </div>
  )
}

/** The dots that drag a row up or down. Pass it handle() from useDragOrder. */
export function DragHandle({ name, ...handle }: { name: string } & ComponentProps<'button'>) {
  return (
    <button type="button" className="icon-btn cursor-grab touch-none select-none active:cursor-grabbing"
      aria-label={`Move ${name}. Drag, or press up or down.`} {...handle}><Icon name="grip" size={20} /></button>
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
