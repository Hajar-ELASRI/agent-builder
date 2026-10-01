import { useEffect, useRef } from 'react'

export default function ConfirmDialog({ title, description, confirmLabel, cancelLabel = 'Cancel', busy = false, onCancel, onConfirm }) {
  const dialogRef = useRef(null)
  const cancelRef = useRef(null)
  const cancelHandler = useRef(onCancel)
  const busyState = useRef(busy)

  cancelHandler.current = onCancel
  busyState.current = busy

  useEffect(() => {
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    cancelRef.current?.focus()

    function handleKey(event) {
      if (event.key === 'Escape' && !busyState.current) cancelHandler.current()
      if (event.key !== 'Tab') return
      const controls = dialogRef.current?.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled)') || []
      if (controls.length === 0) return
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('keydown', handleKey)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [])

  return (
    <div className="dialog-backdrop">
      <section ref={dialogRef} className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-description">
        <span className="dialog-symbol" aria-hidden="true">!</span>
        <h2 id="confirm-dialog-title">{title}</h2>
        <p id="confirm-dialog-description">{description}</p>
        <div className="dialog-actions"><button ref={cancelRef} className="secondary-button" type="button" onClick={onCancel} disabled={busy}>{cancelLabel}</button><button className="danger-button" type="button" onClick={onConfirm} disabled={busy}>{busy ? 'Removing…' : confirmLabel}</button></div>
      </section>
    </div>
  )
}
