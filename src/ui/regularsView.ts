// View helpers for regulars (GAME_DESIGN 6.8): the Menu tab's list, the dish and order-strip marks, and the
// day-summary rows. Restaurant tier only (nothing at the stall). Pure, so they are unit-tested.

import {
  REGULAR_JOIN_FIVE_STARS,
  REGULAR_MAX,
  REGULAR_MAX_HEARTS,
  REGULAR_TIP_PER_HEART,
} from '../sim/constants.ts'
import { joinCandidate, regularBudget, regularProblem } from '../sim/regulars.ts'
import type { Customer, DayStats, Defs, DishId, GameState, Regular, RegularVisit } from '../sim/types.ts'
import { formatMoney } from './format.ts'

/** "♥♥♥♡♡" for 3 hearts. */
export function heartsText(hearts: number): string {
  const n = Math.min(REGULAR_MAX_HEARTS, Math.max(0, hearts))
  return '♥'.repeat(n) + '♡'.repeat(REGULAR_MAX_HEARTS - n)
}

export type RegularStatus = { icon: '✔' | '⚠' | ''; text: string; tone: 'good' | 'warn' | 'plain' }

export type RegularCard = {
  id: number
  name: string
  dish: string
  emoji: string
  hearts: number
  heartsText: string
  /** The tip a happy visit pays now. */
  nextTip: string
  status: RegularStatus
}

export type RegularsView = {
  count: number
  max: number
  cards: RegularCard[]
  /** Progress of the dish closest to winning the next regular, or null. */
  next: string | null
  /** What to do to win the first one, or null once there is a regular. */
  empty: string | null
}

const starsOf = (v: Pick<RegularVisit, 'stars'>): string => (v.stars === undefined ? '' : `${v.stars}★`)

function statusOf(state: GameState, defs: Defs, r: Regular): RegularStatus {
  if (state.phase === 'build') {
    const problem = regularProblem(state, defs, r)
    if (problem === 'offMenu') return { icon: '⚠', text: 'Not on the menu', tone: 'warn' }
    if (problem === 'tooDear') return { icon: '⚠', text: `Too expensive, over ${formatMoney(regularBudget(state, defs, r.dish))}`, tone: 'warn' }
    return { icon: '✔', text: 'Visits today', tone: 'good' }
  }
  if (state.waiting.some((c) => c.regular === r.id)) return { icon: '', text: 'Waiting', tone: 'plain' }
  const visit = state.today.regulars?.find((v) => v.id === r.id)
  if (visit === undefined) {
    // Won at the end of this very day: the first visit is tomorrow.
    return { icon: '', text: state.today.regularJoined?.id === r.id ? 'Visits from tomorrow' : 'Not here yet', tone: 'plain' }
  }
  switch (visit.result) {
    case 'happy':
      return { icon: '✔', text: `Happy, ${starsOf(visit)}`, tone: 'good' }
    case 'unhappy':
      return { icon: '', text: `Unhappy, ${starsOf(visit)}`, tone: 'warn' }
    case 'lost':
      return { icon: '⚠', text: 'Gave up', tone: 'warn' }
    case 'home':
      return { icon: '⚠', text: 'Stayed home', tone: 'warn' }
  }
}

/** The Menu tab's list, or null at the stall. */
export function regularsView(state: GameState, defs: Defs): RegularsView | null {
  if (state.tier !== 'restaurant') return null
  const regulars = state.regulars ?? []
  const cards = regulars.map((r): RegularCard => ({
    id: r.id,
    name: r.name,
    dish: defs.dishes[r.dish]?.name ?? r.dish,
    emoji: defs.dishes[r.dish]?.emoji ?? '',
    hearts: r.hearts,
    heartsText: heartsText(r.hearts),
    nextTip: formatMoney(REGULAR_TIP_PER_HEART * r.hearts),
    status: statusOf(state, defs, r),
  }))
  return {
    count: regulars.length,
    max: REGULAR_MAX,
    cards,
    next: nextRegularText(state, defs),
    empty: regulars.length > 0 ? null : `Serve ${REGULAR_JOIN_FIVE_STARS} five-star plates of one dish in a day to win its first regular.`,
  }
}

/** "Next regular: Soup, 6 / 8 five-star plates yesterday" while there is room and a dish had any; else null. */
export function nextRegularText(state: GameState, defs: Defs): string | null {
  if (state.tier !== 'restaurant' || (state.regulars?.length ?? 0) >= REGULAR_MAX) return null
  const best = joinCandidate(state, defs, state.lastDay)
  if (best === null) return null
  // Once the day has ended, `lastDay` is the day just played.
  const when = state.phase === 'summary' || state.phase === 'won' ? 'today' : 'yesterday'
  return `Next regular: ${defs.dishes[best.dish]?.name ?? best.dish}, ${best.plates} / ${REGULAR_JOIN_FIVE_STARS} five-star plates ${when}`
}

/** The name of the regular whose favourite `dish` is, or null. */
export function favouriteOf(state: Pick<GameState, 'tier' | 'regulars'>, dish: DishId): string | null {
  if (state.tier !== 'restaurant') return null
  return state.regulars?.find((r) => r.dish === dish)?.name ?? null
}

/** Order-strip badge for one waiting customer: the regular's name, or null. */
export function regularBadge(c: Pick<Customer, 'regular'>, regulars: GameState['regulars']): string | null {
  if (c.regular === undefined) return null
  return regulars?.find((r) => r.id === c.regular)?.name ?? 'Regular'
}

export type RegularRow = { key: string; label: string; text: string }

/** Hearts before a visit: the tip gives it for a happy one; a lost or missed visit took one. */
function heartsBefore(v: RegularVisit): number {
  if (v.result === 'happy') return v.tip / REGULAR_TIP_PER_HEART
  return v.result === 'unhappy' ? v.hearts : v.hearts + 1
}

function visitText(v: RegularVisit): string {
  const before = heartsBefore(v)
  const hearts = before === v.hearts ? `♥ ${v.hearts}` : `♥ ${before} → ${v.hearts}`
  const result =
    v.result === 'happy'
      ? `✔ Happy ${starsOf(v)}, +${formatMoney(v.tip)} tip`
      : v.result === 'unhappy'
        ? `Unhappy ${starsOf(v)}`
        : v.result === 'lost'
          ? '⚠ Gave up'
          : '⚠ Stayed home'
  return `${result}, ${hearts}${v.hearts === 0 ? '. Left for good' : ''}`
}

/** The day summary's "Regulars" rows: one per visit, then the new regular. Empty when there is nothing to show. */
export function regularSummaryRows(day: Pick<DayStats, 'regulars' | 'regularJoined'>, defs: Defs): RegularRow[] {
  const label = (name: string, dish: DishId): string => `${name} (${defs.dishes[dish]?.name ?? dish})`
  const rows = (day.regulars ?? []).map((v) => ({ key: `visit-${v.id}`, label: label(v.name, v.dish), text: visitText(v) }))
  const joined = day.regularJoined
  if (joined !== undefined) rows.push({ key: `joined-${joined.id}`, label: label(joined.name, joined.dish), text: 'New regular' })
  return rows
}

/** Cents the regulars tipped that day (already in its sales). */
export function regularTips(day: Pick<DayStats, 'regulars'>): number {
  return (day.regulars ?? []).reduce((sum, v) => sum + v.tip, 0)
}
