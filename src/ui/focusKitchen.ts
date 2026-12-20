// After Open for service or Back to kitchen, the control that had focus is gone.
// Put focus on the kitchen grid when it is on screen, otherwise on another visible
// build control. Never scroll the page to chase a control that is out of view.

import { debugLog } from './debug.ts'

export type ViewRect = { top: number; bottom: number; left: number; right: number; width: number; height: number }
export type ViewSize = { width: number; height: number }

/** True when any part of the rect is inside the viewport. */
export function rectInViewport(rect: ViewRect, view: ViewSize): boolean {
  return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.top < view.height && rect.left < view.width
}

function inViewport(el: Element): boolean {
  return rectInViewport(el.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight })
}

function focusIfVisible(el: Element | null, reason: string, target: string): boolean {
  if (!(el instanceof HTMLElement) || !inViewport(el)) return false
  if (el instanceof HTMLButtonElement && el.disabled) return false
  el.focus({ preventScroll: true })
  debugLog('[ui]', 'focus kitchen', reason, target)
  return true
}

/** Focus the grid, or a visible fallback, without scrolling. */
export function focusKitchenControl(reason: string): void {
  if (focusIfVisible(document.querySelector('.grid-canvas'), reason, 'grid')) return
  if (focusIfVisible(document.querySelector('.open-btn'), reason, 'open')) return
  if (focusIfVisible(document.querySelector('.tut-btn'), reason, 'guide')) return
  if (focusIfVisible(document.querySelector('.seg-btn[aria-pressed="true"]'), reason, 'speed')) return
  debugLog('[ui]', 'focus kitchen', reason, 'none visible')
}

/** Wait until dialog close / unmount has restored or dropped focus, then land on the kitchen. */
export function focusKitchenAfterPaint(reason: string): void {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => focusKitchenControl(reason))
  })
}
