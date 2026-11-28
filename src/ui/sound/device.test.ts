// Tests for the Web Audio wrapper with a fake context.

import { describe, expect, it } from 'vitest'
import { CUES } from './cues.ts'
import { createAudioDevice, MASTER_GAIN } from './device.ts'

function fakeContext() {
  const log = { started: 0 }
  const param = { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined, value: 0 }
  const gains: { value: number }[] = []
  const ctx = {
    state: 'suspended',
    currentTime: 0,
    destination: {},
    createGain: () => {
      const gain = { ...param }
      gains.push(gain)
      return { gain, connect: () => undefined, disconnect: () => undefined }
    },
    createOscillator: () => ({
      type: 'sine',
      frequency: param,
      connect: () => undefined,
      disconnect: () => undefined,
      start: () => (log.started += 1),
      stop: () => undefined,
      onended: null,
    }),
    resume: () => {
      ctx.state = 'running'
      return Promise.resolve()
    },
    suspend: () => {
      ctx.state = 'suspended'
      return Promise.resolve()
    },
  }
  return { ctx: ctx as unknown as AudioContext, log, gains }
}

describe('createAudioDevice', () => {
  it('creates no context until unlocked, then plays one oscillator per note', () => {
    const fake = fakeContext()
    let made = 0
    const device = createAudioDevice(() => {
      made += 1
      return fake.ctx
    })
    expect(device.play(CUES.sale.notes)).toBe(false)
    expect(made).toBe(0)
    device.unlock()
    device.unlock()
    expect(made).toBe(1)
    expect(device.play(CUES.sale.notes)).toBe(true)
    expect(fake.log.started).toBe(CUES.sale.notes.length)
    device.suspend()
    expect(device.play(CUES.sale.notes)).toBe(false)
  })

  it('uses the set gain for the master, before and after the context exists', () => {
    const fake = fakeContext()
    let made = 0
    const device = createAudioDevice(() => {
      made += 1
      return fake.ctx
    })
    device.setGain(0.05)
    expect(made).toBe(0)
    device.unlock()
    const master = fake.gains[0]
    expect(master.value).toBe(0.05)
    device.setGain(0.3)
    expect(master.value).toBe(0.3)
  })

  it('starts at the default master gain', () => {
    const fake = fakeContext()
    createAudioDevice(() => fake.ctx).unlock()
    expect(fake.gains[0].value).toBe(MASTER_GAIN)
  })

  it('is harmless without Web Audio or when the context cannot be made', () => {
    const none = createAudioDevice(null)
    none.unlock()
    expect(none.available()).toBe(false)
    expect(none.play(CUES.sale.notes)).toBe(false)
    const broken = createAudioDevice(() => {
      throw new Error('blocked')
    })
    expect(() => broken.unlock()).not.toThrow()
    expect(broken.available()).toBe(false)
    expect(broken.play(CUES.sale.notes)).toBe(false)
  })
})
