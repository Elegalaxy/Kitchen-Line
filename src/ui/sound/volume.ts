// Volume choice (GAME_DESIGN section 10): three levels of the one master gain, plus the settings
// menu's view logic. Medium is the default and what anything unreadable counts as. The loudest
// level must not clip: MAX_VOICES cues at the highest note peak stay below full scale.

export type Volume = 'low' | 'medium' | 'high'

export const DEFAULT_VOLUME: Volume = 'medium'

export const VOLUMES: readonly { id: Volume; label: string; gain: number }[] = [
  { id: 'low', label: 'Low', gain: 0.05 },
  { id: 'medium', label: 'Medium', gain: 0.12 },
  { id: 'high', label: 'High', gain: 0.3 },
]

export function volumeGain(volume: Volume): number {
  return VOLUMES.find((v) => v.id === volume)!.gain
}

/** A stored value, or the default when it is missing or not one of the levels. */
export function parseVolume(raw: string | null | undefined): Volume {
  return VOLUMES.find((v) => v.id === raw)?.id ?? DEFAULT_VOLUME
}

/** Why the volume cannot be changed (shown in the menu), or null when it can. */
export function volumeBlockReason(soundOn: boolean, available: boolean): string | null {
  if (!available) return 'No sound in this browser'
  return soundOn ? null : 'Turn Sound on first'
}
