// Remembers whether the phone goals panel was left open (GoalTracker). A per-browser preference
// under its own key, not part of the game save. Folded unless the stored value says open;
// storage may be missing or blocked.

import type { StorageLike } from './persistence.ts'

export const GOALS_OPEN_KEY = 'kitchen-line.goals-open.v1'

export function readGoalsOpen(storage: StorageLike | null): boolean {
  try {
    return storage?.getItem(GOALS_OPEN_KEY) === '1'
  } catch {
    return false
  }
}

export function writeGoalsOpen(storage: StorageLike | null, open: boolean): void {
  try {
    storage?.setItem(GOALS_OPEN_KEY, open ? '1' : '0')
  } catch {
    // The panel still opens and folds for this session.
  }
}
