// Viewport checks used when restoring kitchen focus after a phase change.

import { describe, expect, it } from 'vitest'
import { rectInViewport } from './focusKitchen.ts'

const view = { width: 390, height: 844 }
const box = (over: Partial<{ top: number; bottom: number; left: number; right: number; width: number; height: number }> = {}) => ({
  top: 100, bottom: 300, left: 16, right: 282, width: 266, height: 200, ...over,
})

describe('rectInViewport', () => {
  it('accepts a grid that is fully or partly on screen', () => {
    expect(rectInViewport(box(), view)).toBe(true)
    expect(rectInViewport(box({ top: 800, bottom: 1000 }), view)).toBe(true)
    expect(rectInViewport(box({ top: -40, bottom: 160 }), view)).toBe(true)
  })

  it('rejects a grid that is fully above, below or beside the viewport, or has no size', () => {
    expect(rectInViewport(box({ top: -220, bottom: -20 }), view)).toBe(false)
    expect(rectInViewport(box({ top: 844, bottom: 1044 }), view)).toBe(false)
    expect(rectInViewport(box({ left: 400, right: 666 }), view)).toBe(false)
    expect(rectInViewport(box({ width: 0, height: 0, right: 16, bottom: 100 }), view)).toBe(false)
  })
})
