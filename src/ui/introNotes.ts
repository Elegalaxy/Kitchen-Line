// One-time notes that introduce the systems a player meets late: rent, the dining room and away
// pay when the restaurant opens, branch managers when the chain stage opens. Which notes were
// dismissed is a per-browser preference (not part of the save). Numbers come from the rules, so
// the text cannot drift from the game. Pure apart from the storage passed in.

import {
  AWAY_PERCENT,
  AWAY_SHIFT_CAP,
  AWAY_SHIFT_HOURS,
  MANAGER_WAGE,
  REGULAR_JOIN_FIVE_STARS,
  REGULAR_MAX_HEARTS,
  REGULAR_TIP_PER_HEART,
  WAITER_WAGE,
} from '../sim/constants.ts'
import { flagshipRent } from '../sim/overhead.ts'
import type { Defs, GameState } from '../sim/types.ts'
import { formatMoney } from './format.ts'
import type { StorageLike } from './persistence.ts'
import type { SideTab } from './sideTabs.ts'

export const INTRO_KEY = 'kitchen-line.intro.v1'

export type IntroId = 'restaurant' | 'chain'

export type IntroNoteView = {
  id: IntroId
  title: string
  rows: { label: string; text: string }[]
  tab: SideTab
  openLabel: string
}

export function readSeenIntros(storage: StorageLike | null): IntroId[] {
  if (storage === null) return []
  try {
    const raw = storage.getItem(INTRO_KEY) ?? ''
    return raw.split(',').filter((id): id is IntroId => id === 'restaurant' || id === 'chain')
  } catch {
    return []
  }
}

export function writeSeenIntros(storage: StorageLike | null, seen: readonly IntroId[]): void {
  if (storage === null) return
  try {
    storage.setItem(INTRO_KEY, seen.join(','))
  } catch {
    // Storage can be missing or full. The note still stays closed for this session.
  }
}

/** The note to show now: build phase only, one at a time, the restaurant first. */
export function introNote(
  state: Pick<GameState, 'phase' | 'tier' | 'won' | 'expansion' | 'prestige'>,
  defs: Defs,
  seen: readonly IntroId[],
): IntroNoteView | null {
  if (state.phase !== 'build' || state.tier !== 'restaurant') return null
  if (!seen.includes('restaurant')) {
    return {
      id: 'restaurant',
      title: 'New with your restaurant',
      rows: [
        { label: 'Rent', text: `${formatMoney(flagshipRent(state, defs))} each night. A bigger kitchen costs more.` },
        {
          label: 'Dining room',
          text: `In the Upgrades tab. Tables earn tips; each waiter costs ${formatMoney(WAITER_WAGE)} a night.`,
        },
        {
          label: 'Time away',
          text: `Every ${AWAY_SHIFT_HOURS} h away pays ${AWAY_PERCENT}% of your last day's profit, up to ${AWAY_SHIFT_HOURS * AWAY_SHIFT_CAP} h.`,
        },
        {
          label: 'Regulars',
          text: `Serve ${REGULAR_JOIN_FIVE_STARS} five-star plates of one dish in a day to win one. Happy visits tip up to ${formatMoney(REGULAR_TIP_PER_HEART * REGULAR_MAX_HEARTS)}. Listed on the Menu tab.`,
        },
      ],
      tab: 'upgrades',
      openLabel: 'Open Upgrades',
    }
  }
  if (state.won === true && !seen.includes('chain')) {
    return {
      id: 'chain',
      title: 'New with your chain',
      rows: [
        { label: 'Local tastes', text: 'Each branch site likes different dishes.' },
        {
          label: 'Managers',
          text: `${formatMoney(MANAGER_WAGE)} a night per branch. A manager lets you change that branch's menu and prices.`,
        },
      ],
      tab: 'branches',
      openLabel: 'Open Branches',
    }
  }
  return null
}
