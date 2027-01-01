import { useState } from 'react'
import { SessionEditor } from './SessionEditor'

/** Logs time by typing the start and stop, starting from the given item, or a key from generalKey. */
export function LogTimeButton({ itemId }: { itemId: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="btn btn-quiet" onClick={() => setOpen(true)}>Log time</button>
      {open && <SessionEditor itemId={itemId} onClose={() => setOpen(false)} />}
    </>
  )
}
