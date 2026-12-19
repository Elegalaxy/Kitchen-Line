// Advisory only: players can fix the listed production routes or open as planned.
import { useEffect, useRef } from 'react'
import type { ServiceIssue } from './serviceReadiness.ts'

export default function ServiceWarning({ issues, onCancel, onOpen }: {
  issues: ServiceIssue[]
  onCancel: () => void
  onOpen: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    cancelRef.current?.focus()
    return () => dialog?.close()
  }, [])
  const cancel = (): void => {
    ref.current?.close()
    onCancel()
  }

  return (
    <dialog
      ref={ref}
      className="modal confirm-modal service-warning"
      aria-labelledby="service-warning-title"
      aria-describedby="service-warning-help"
      onCancel={(e) => {
        e.preventDefault()
        cancel()
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <h2 id="service-warning-title" className="sum-title">Open without a complete menu?</h2>
      <p id="service-warning-help" className="notice-help">These menu items have no production route to a pass:</p>
      <ul className="service-warning-list">
        {issues.map(({ dish, name, hint }) => (
          <li key={dish}><strong>{name}</strong>: {hint}</li>
        ))}
      </ul>
      <div className="confirm-actions">
        <button type="button" className="btn-quiet" onClick={onOpen}>Open anyway</button>
        <button ref={cancelRef} type="button" className="btn-primary" onClick={cancel}>Keep building</button>
      </div>
    </dialog>
  )
}
