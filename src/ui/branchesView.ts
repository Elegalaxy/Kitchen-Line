// View helper for the Branches tab (GAME_DESIGN 8.1): the KPI row, the next-site card and one card per
// branch. Disabled reasons come from the sim's own checks (openBranchProblem, refitProblem, retestProblem, closeProblem), so
// the buttons and the commands cannot disagree. Pure, unit-tested.

import { BRANCH_MAX, BRANCH_MENU_FEE, BRANCH_OPEN_FEES, BRANCH_RETEST_FEE, MANAGER_WAGE } from '../sim/constants.ts'
import { branchBlueprintOf, keptPausedPantries, sameBlueprint } from '../sim/blueprint.ts'
import { profitOf } from '../sim/economy.ts'
import {
  closeProblem,
  branchMenuProblem,
  closeRefund,
  isMainDish,
  localPrice,
  nextArea,
  openBranchCost,
  openBranchProblem,
  refitCost,
  refitProblem,
  retestProblem,
  wageOf,
} from '../sim/branches.ts'
import { branchMaxOf, prestigeOf, rentPercentOf, scaledRent, tierDef } from '../sim/prestige.ts'
import { currentSeason } from '../sim/season.ts'
import type { BranchAreaDef, BranchPricePercent, Defs, DishId, GameState, RejectReason } from '../sim/types.ts'
import { formatMoney, reasonText } from './format.ts'
import { moneyDelta } from './daySummaryView.ts'
import type { DeltaView } from './daySummaryView.ts'

/** Signed money, "+$12.00" / "-$3.50" (never colour alone). */
export function signedMoney(cents: number): string {
  return `${cents > 0 ? '+' : ''}${formatMoney(cents)}`
}

/** Visible text for why a Branches action is unavailable. */
export function branchReason(why: RejectReason | null, cost: number): string | null {
  if (why === null) return null
  if (why === 'cannot afford') return `Needs ${formatMoney(cost)}`
  if (why === 'wrong phase') return 'Only between days: wait for the day to end'
  return reasonText(why)
}

/** What the branches made last night in total (cents), or null when no branch ran. */
export function lastNightNet(state: GameState): number | null {
  const rows = state.lastDay?.branches
  if (rows === undefined || rows.length === 0) return null
  return rows.reduce((sum, r) => sum + r.net, 0)
}

export type BranchKpis = {
  count: number
  countText: string
  /** "+$120.00", or "–" before the first branch night. */
  lastNightText: string
  /** Arrow plus change versus the night before (flagship-style delta), or null. */
  lastNightDelta: DeltaView | null
  lastNightTone: 'good' | 'bad' | 'flat'
  chainProfitText: string
}

/** "Rent +25% (prestige Bronze)" while a prestige tier scales the rent, else null. */
export function rentHint(state: GameState, defs: Defs): string | null {
  const percent = rentPercentOf(state, defs)
  const tier = tierDef(defs, prestigeOf(state))
  return percent === 100 || tier === undefined ? null : `Rent +${percent - 100}% (prestige ${tier.name})`
}

/** `defs` gives the prestige tier's branch limit; without it the base limit shows. */
export function branchKpis(state: GameState, defs?: Defs): BranchKpis {
  const count = state.branches?.length ?? 0
  const net = lastNightNet(state)
  const prev = state.prevDay?.branches
  const prevNet = prev === undefined || prev.length === 0 ? null : prev.reduce((s, r) => s + r.net, 0)
  return {
    count,
    countText: `${count} / ${defs === undefined ? BRANCH_MAX : branchMaxOf(state, defs)}`,
    lastNightText: net === null ? '–' : signedMoney(net),
    lastNightDelta: net === null || prevNet === null ? null : moneyDelta(net - prevNet),
    lastNightTone: net === null || net === 0 ? 'flat' : net > 0 ? 'good' : 'bad',
    chainProfitText: formatMoney(state.chainProfit ?? 0),
  }
}

/** One local taste of a site: ▲ more wanted, ▼ less wanted (never colour alone). */
export type TasteView = { id: DishId; name: string; arrow: '▲' | '▼'; percent: number }

export function tastesOf(area: BranchAreaDef | undefined, defs: Defs): TasteView[] {
  return Object.entries(area?.tastePercent ?? {})
    .filter(([, percent]) => percent !== 100)
    .map(([id, percent]) => ({ id, name: defs.dishes[id]?.name ?? id, arrow: percent > 100 ? '▲' : '▼', percent }))
}

/** One dish of a branch's blueprint menu in the local menu form. */
export type LocalDishView = { dish: DishId; name: string; emoji: string; main: boolean; price: number }

/** The price of a blueprint price at `percent`, as text. */
export function localPriceText(item: LocalDishView, percent: BranchPricePercent, defs: Defs): string {
  return formatMoney(localPrice(item.price, percent, defs.dishes[item.dish]?.refPrice ?? item.price))
}

/** Why the chosen local menu cannot be applied, as visible text, or null. */
export function localMenuReason(state: GameState, defs: Defs, id: number, off: DishId[], percent: BranchPricePercent): string | null {
  const b = state.branches?.find((x) => x.id === id)
  if (b?.manager === true && !b.blueprint.menu.some((m) => isMainDish(defs, m.dish) && !off.includes(m.dish))) return 'Keep at least one main dish'
  return branchReason(branchMenuProblem(state, defs, id, off, percent), BRANCH_MENU_FEE)
}

export type NextSiteView = {
  name: string
  emoji: string
  demandText: string
  budgetText: string
  tastes: TasteView[]
  rentText: string
  /** Prestige note on the rent ("Rent +25% (prestige Bronze)"), or null at tier 0. */
  rentHint: string | null
  /** Blueprint value, fee and total. */
  valueText: string
  feeText: string
  totalText: string
  reason: string | null
}

/** The next site card, or null when every branch is open (or no sites exist). */
export function nextSiteView(state: GameState, defs: Defs): NextSiteView | null {
  const area = nextArea(state, defs)
  if (area === null || (state.branches?.length ?? 0) >= branchMaxOf(state, defs)) return null
  const total = openBranchCost(state, defs)
  const n = state.branches?.length ?? 0
  const fee = BRANCH_OPEN_FEES[Math.min(n, BRANCH_OPEN_FEES.length - 1)] ?? 0
  return {
    name: area.name,
    emoji: area.emoji,
    demandText: `${area.demandPercent}%`,
    budgetText: `${area.budgetPercent ?? 100}%`,
    tastes: tastesOf(area, defs),
    rentText: `${formatMoney(scaledRent(state, defs, area.rent))} / night`,
    rentHint: rentHint(state, defs),
    valueText: formatMoney(total - fee),
    feeText: formatMoney(fee),
    totalText: formatMoney(total),
    reason: branchReason(openBranchProblem(state, defs), total),
  }
}

export type BranchCardView = {
  id: number
  name: string
  emoji: string
  demandText: string
  rentText: string
  rentHint: string | null
  expectedText: string
  /** Last night's net for this branch ("–" when it has not run yet). */
  lastNightText: string
  lastNightTone: 'good' | 'bad' | 'flat'
  upToDate: boolean
  badge: string
  refitCostText: string
  refitReason: string | null
  retestFeeText: string
  retestReason: string | null
  /** The day of the stored test result, with its season when the game has seasons. */
  lastTestedText: string
  /** Says the season has changed since the stored test result, else null. */
  seasonHint: string | null
  /** What closing pays back. */
  closeRefundText: string
  closeReason: string | null
  budgetText: string
  tastes: TasteView[]
  managed: boolean
  wageText: string
  /** Expected net per night (cents, after rent and wage). */
  expectedNet: number
  menu: LocalDishView[]
  off: DishId[]
  pricePercent: BranchPricePercent
  menuFeeText: string
}

/** Tells the player that a new or refitted branch will not restart their paused pantries. */
export function pausedPantryNote(state: GameState): string | null {
  const n = keptPausedPantries(state).length
  if (n === 0) return null
  return `${n} paused ${n === 1 ? 'pantry stays' : 'pantries stay'} paused in a branch you open or refit.`
}

export function branchCards(state: GameState, defs: Defs): BranchCardView[] {
  const bp = branchBlueprintOf(state, defs)
  return (state.branches ?? []).map((b) => {
    const area = (defs.branchAreas ?? []).find((a) => a.id === b.areaId)
    const rent = scaledRent(state, defs, area?.rent ?? 0)
    const night = state.lastDay?.branches?.find((r) => r.id === b.id)
    const upToDate = sameBlueprint(b.blueprint, bp)
    const cost = refitCost(state, defs, b)
    const expected = b.expected.profit - rent - wageOf(b)
    const season = currentSeason(state, defs, b.blueprintDay)
    const now = currentSeason(state, defs)
    return {
      id: b.id,
      name: area?.name ?? b.areaId,
      emoji: area?.emoji ?? '',
      demandText: area === undefined ? '–' : `${area.demandPercent}%`,
      rentText: `${formatMoney(rent)} / night`,
      rentHint: rentHint(state, defs),
      expectedText: `${signedMoney(expected)} / night`,
      lastNightText: night === undefined ? '–' : signedMoney(night.net),
      lastNightTone: night === undefined || night.net === 0 ? 'flat' : night.net > 0 ? 'good' : 'bad',
      upToDate,
      badge: upToDate ? 'Up to date' : 'Flagship changed',
      refitCostText: formatMoney(cost),
      refitReason: branchReason(refitProblem(state, defs, b.id), cost),
      retestFeeText: formatMoney(BRANCH_RETEST_FEE),
      retestReason: branchReason(retestProblem(state, b.id), BRANCH_RETEST_FEE),
      lastTestedText: season === null ? `Day ${b.blueprintDay}` : `Day ${b.blueprintDay} · ${season.name}`,
      seasonHint: season === null || now === null || season.id === now.id ? null : `Now ${now.name}: a retest may change the result`,
      closeRefundText: formatMoney(closeRefund(b)),
      closeReason: branchReason(closeProblem(state, b.id), 0),
      budgetText: `${area?.budgetPercent ?? 100}%`,
      tastes: tastesOf(area, defs),
      managed: b.manager === true,
      wageText: `${formatMoney(MANAGER_WAGE)} / night`,
      expectedNet: expected,
      menu: b.blueprint.menu.map((m) => ({
        dish: m.dish,
        name: defs.dishes[m.dish]?.name ?? m.dish,
        emoji: defs.dishes[m.dish]?.emoji ?? '',
        main: isMainDish(defs, m.dish),
        price: m.price,
      })),
      off: b.local?.off ?? [],
      pricePercent: b.local?.pricePercent ?? 100,
      menuFeeText: formatMoney(BRANCH_MENU_FEE),
    }
  })
}

/** One line per branch for the day summary plus the chain total; null when no branch ran. */
export type BranchSummaryView = {
  rows: { id: number; name: string; emoji: string; net: number; rent: number; wage?: number }[]
  totalNet: number
  /** Flagship profit plus the branch nets. */
  chainTotal: number
}

export function branchSummary(state: GameState, defs: Defs): BranchSummaryView | null {
  const last = state.lastDay
  if (last === null || last.branches === undefined || last.branches.length === 0) return null
  const rows = last.branches.map((r) => {
    const b = state.branches?.find((x) => x.id === r.id)
    const area = (defs.branchAreas ?? []).find((a) => a.id === b?.areaId)
    return { id: r.id, name: area?.name ?? `Branch ${r.id}`, emoji: area?.emoji ?? '', net: r.net, rent: r.rent, ...(r.wage === undefined ? {} : { wage: r.wage }) }
  })
  const totalNet = rows.reduce((s, r) => s + r.net, 0)
  return { rows, totalNet, chainTotal: profitOf(last) + totalNet }
}

