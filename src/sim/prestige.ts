// Prestige tiers (GAME_DESIGN 8.2, Prestige tiers; provisional, 2026-12-16). Pure helpers over `GameState` and
// `MetaState` for the tier a run is played at and what it changes (numbers in content/prestige.ts):
//   prestigeOf / tierDef   the tier of a state (absent = 0) and its def (none for tier 0)
//   rentPercentOf / scaledRent   branch rent percent and the rent in cents, rounded (100% at tier 0)
//   branchMaxOf / ruleSlotsOf    the limits at the tier (BRANCH_MAX and RULE_SLOTS at tier 0)
//   patienceDeltaOf        percent change of ordinary customers' patience at the tier (0 without one; Gold -20)
//   playTierOf / choosePlayTier   the tier the next run is played at (0 to the tier reached; absent = the tier reached)
//   rankUp                 buy the next tier with franchise points, between runs; the tier reached never goes down (a run can be played below it)
// Tier 0 changes nothing: every function returns the base game's value.

import { BRANCH_MAX, RULE_SLOTS } from './constants.ts'
import type { FranchiseResult } from './franchise.ts'
import type { Defs, MetaState, PrestigeTierDef } from './types.ts'

/** The tier of a run or a meta (absent = 0). */
export function prestigeOf(source: { prestige?: number }): number {
  return source.prestige ?? 0
}

/** The def of tier `n`, or undefined for tier 0 and for a tier the defs do not have. */
export function tierDef(defs: Defs, n: number): PrestigeTierDef | undefined {
  return n > 0 ? defs.prestige?.find((t) => t.tier === n) : undefined
}

/** Branch rent percent at the state's tier (100 at tier 0). */
export function rentPercentOf(source: { prestige?: number }, defs: Defs): number {
  return tierDef(defs, prestigeOf(source))?.rentPercent ?? 100
}

/** A site's rent in cents at the state's tier: `round(rent x percent / 100)`. */
export function scaledRent(source: { prestige?: number }, defs: Defs, rent: number): number {
  const percent = rentPercentOf(source, defs)
  return percent === 100 ? rent : Math.round((rent * percent) / 100)
}

/** The most branches that can be open at the state's tier (BRANCH_MAX at tier 0). */
export function branchMaxOf(source: { prestige?: number }, defs: Defs): number {
  return tierDef(defs, prestigeOf(source))?.branchMax ?? BRANCH_MAX
}

/** The house-rule slots at the meta's tier (RULE_SLOTS at tier 0). */
export function ruleSlotsOf(source: { prestige?: number }, defs: Defs): number {
  return tierDef(defs, prestigeOf(source))?.ruleSlots ?? RULE_SLOTS
}

/** Percent change of ordinary customers' patience at the state's tier (0 at tier 0 and where the def has none). */
export function patienceDeltaOf(source: { prestige?: number }, defs: Defs): number {
  return tierDef(defs, prestigeOf(source))?.patienceDelta ?? 0
}

/** The tier the meta's next run is played at: `meta.playTier`, at most the tier reached (absent = the tier reached). */
export function playTierOf(meta: MetaState): number {
  const reached = prestigeOf(meta)
  return Math.min(meta.playTier ?? reached, reached)
}

/**
 * Choose the tier the next run is played at (GAME_DESIGN 8.2, Play tier). Refused: "tier not reached" above the tier
 * reached or below 0 or not a whole number. Choosing the tier reached clears the field (absent = the tier reached).
 */
export function choosePlayTier(meta: MetaState, tier: number): FranchiseResult {
  if (!Number.isInteger(tier) || tier < 0 || tier > prestigeOf(meta)) return { ok: false, reason: 'tier not reached' }
  const next = { ...meta }
  if (tier === prestigeOf(meta)) delete next.playTier
  else next.playTier = tier
  return { ok: true, meta: next }
}

/**
 * Buy the next tier with franchise points. Refused: "top tier reached" (no next tier), "needs N points", and
 * "finish a chain at tier N first" when no franchised run in the history was played at the current tier or above
 * (tier 0 counts any franchised run). The tier never goes down, and ranking up clears the play tier choice (the new tier is the default).
 */
export function rankUp(meta: MetaState, defs: Defs): FranchiseResult {
  const current = prestigeOf(meta)
  const next = tierDef(defs, current + 1)
  if (next === undefined) return { ok: false, reason: 'top tier reached' }
  if (meta.points < next.cost) return { ok: false, reason: `needs ${next.cost} points` }
  if (!meta.history.some((h) => prestigeOf(h) >= current)) return { ok: false, reason: `finish a chain at tier ${current} first` }
  const ranked: MetaState = { ...meta, points: meta.points - next.cost, prestige: next.tier }
  delete ranked.playTier
  return { ok: true, meta: ranked }
}
