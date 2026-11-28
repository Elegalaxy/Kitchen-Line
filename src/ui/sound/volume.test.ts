// Tests for the volume levels, their stored form and the menu's disabled reason.

import { describe, expect, it } from 'vitest'
import { CUES, MAX_VOICES } from './cues.ts'
import { MASTER_GAIN } from './device.ts'
import { parseVolume, volumeBlockReason, volumeGain, VOLUMES } from './volume.ts'

describe('volume', () => {
  it('has Medium at the default master gain, between Low and High', () => {
    expect(VOLUMES.map((v) => v.id)).toEqual(['low', 'medium', 'high'])
    expect(volumeGain('medium')).toBe(MASTER_GAIN)
    expect(volumeGain('low')).toBeLessThan(volumeGain('medium'))
    expect(volumeGain('high')).toBeGreaterThan(volumeGain('medium'))
  })

  it('cannot clip with every voice at the highest note peak', () => {
    const peak = Math.max(...Object.values(CUES).flatMap((c) => c.notes.map((n) => n.peak)))
    expect(MAX_VOICES * peak * volumeGain('high')).toBeLessThan(1)
  })

  it('reads anything unknown as Medium', () => {
    expect(parseVolume('low')).toBe('low')
    expect(parseVolume('high')).toBe('high')
    for (const raw of [null, undefined, '', 'loud', 'HIGH', '0.3']) expect(parseVolume(raw)).toBe('medium')
  })

  it('says why the choice is disabled', () => {
    expect(volumeBlockReason(true, true)).toBeNull()
    expect(volumeBlockReason(false, true)).toBe('Turn Sound on first')
    expect(volumeBlockReason(true, false)).toBe('No sound in this browser')
    expect(volumeBlockReason(false, false)).toBe('No sound in this browser')
  })
})
