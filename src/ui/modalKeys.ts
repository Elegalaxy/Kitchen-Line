// Keyboard handling shared by the modal dialogs (day summary, end screen): every key stays
// inside the dialog (no hotkeys behind it), Esc does nothing and Tab cycles between the
// dialog's focusable elements. Initial focus may sit on the heading (`tabindex="-1"`),
// which is not in the Tab cycle; Shift+Tab from there still wraps to the last control.

import type { KeyboardEvent } from 'react'

export function handleModalKeys(e: KeyboardEvent<HTMLElement>, dialog: HTMLElement | null): void {
  e.stopPropagation()
  if (e.key === 'Escape') {
    e.preventDefault()
    return
  }
  if (e.key !== 'Tab') return
  const nodes = dialog?.querySelectorAll<HTMLElement>('button, [tabindex="0"]')
  if (nodes === undefined || nodes.length === 0) return
  const first = nodes[0]
  const last = nodes[nodes.length - 1]
  const active = document.activeElement
  const inTabList = active instanceof HTMLElement && Array.from(nodes).includes(active)
  if (e.shiftKey && (active === first || !inTabList)) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && active === last) {
    e.preventDefault()
    first.focus()
  }
}
