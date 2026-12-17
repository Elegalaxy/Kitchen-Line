// Harness side of the franchise prestige (GAME_DESIGN 8.2): the scripted player's spend policy and
// the `--meta` journey (run 1 to the chain end screen, franchise, run 2 and optionally run 3 on the
// next run seed with the perks). Pure: no console, clock or process.
//
// Spend policy (documented, harness only): repeatedly buy the next level of the FIRST perk in the order
// seedMoney, goodName, biggerStall whose next level is affordable (an unaffordable level is skipped, not
// saved for). With the typical 32 to 37 points that is seed money 3 (27) plus good name 1 (5).
// (A first try, "cheapest affordable level first", bought good name 2 + seed money 2 and was slower.)
// With the starter kitchen (`--meta` default, `--no-starterkit` turns it off) the order is starterKit first, then
// the three above: the kitchen is bought once a run has saved one (buyPerk refuses it before that).
// Blueprint library: each run's kitchen is saved into the first free slot (none free: the library is kept) and
// the most recently saved one starts the next run.
// House rules (GAME_DESIGN 8.2) are never bought by the policy. For measurement only, `--rule <id>` gives a rule
// free at its top level from run 2 on top of that spend, and `--rule-compare` plays run 1 once per seed and then
// run 2 on the same seed once without a rule and once per variant (each rule alone, plus one pair).
// `--spend-compare` lets the player BUY rules instead (spendWithRules): starter kitchen first, then the chosen rule perks
// (each at its top level when affordable, at most RULE_SLOTS, switched on), then the leftover the old way.
// The "kit+best by need" policy of `--spend-compare` chooses the rules per seed from that seed's run 1 (ruleNeeds): each rule is
// scored by the money per restaurant day it would have earned in the player's own run-1 days, divided by its franchise point price.
// Prestige tiers (GAME_DESIGN 8.2, `--prestige`, measurement only): after each franchise the player calls `rankUp` first (when the
// points allow it and a run at the current tier is booked), then spends what is left as above. It never saves points for a tier.
// Approximations (the day stats carry no per-item or per-dish money, and the sim is not touched):
//  - the average ingredient cost is the mean pantry cost of the raw items in the defs (wasted items are counted, not priced);
//  - the trend dish sales are trendServed x the dish's refPrice (the player's menu price is not in the day stats);
//  - a write-up day is a restaurant day with a served critic of RULE_WRITEUP_MIN_STARS or more stars (the bonus pays the day after,
//    and is not counted when the run ends first).

import { RULE_SLOTS, RULE_SUPPLIER_PERCENT, RULE_TREND_BONUS_PERCENT, RULE_WRITEUP_MIN_STARS, RULE_WRITEUP_PERCENT } from '../sim/constants.ts'
import { reputationOf } from '../sim/customers.ts'
import { activeKitOf, buyPerk, chooseRules, emptyMeta, franchisePoints, libraryOf, perkCost, recordFranchise } from '../sim/franchise.ts'
import { prestigeOf, rankUp, scaledRent } from '../sim/prestige.ts'
import { isRulePerk } from '../sim/rules.ts'
import type { FranchisePoints } from '../sim/franchise.ts'
import type { Defs, MetaState } from '../sim/types.ts'
import { runJourney } from './player.ts'
import type { DayLog, JourneyResult, PlayerOptions } from './player.ts'
import { formatMoney } from './run.ts'

/** Priority order of the spend policy. */
export const SPEND_ORDER = ['seedMoney', 'goodName', 'biggerStall']

/** The order with the starter kitchen first (the `--meta` default). */
export const KIT_SPEND_ORDER = ['starterKit', ...SPEND_ORDER]
/** Only the starter kitchen (to measure what it is worth on its own; the other points stay unspent). */
export const KIT_ONLY_ORDER = ['starterKit']

/** Spend the points by the policy above; returns the new meta and the perk ids bought, in order. */
export function spendPoints(meta: MetaState, defs: Defs, order: string[] = SPEND_ORDER): { meta: MetaState; bought: string[] } {
  let current = meta
  const bought: string[] = []
  for (;;) {
    const best =
      order.find((id) => {
        const cost = perkCost(current, defs, id)
        return cost !== null && cost <= current.points && buyPerk(current, defs, id).ok
      }) ?? null
    if (best === null) return { meta: current, bought }
    const r = buyPerk(current, defs, best)
    if (!r.ok) return { meta: current, bought }
    current = r.meta
    bought.push(best)
  }
}

/** The meta with the rules owned at their top level and switched on, free (measurement only). */
export function grantRules(meta: MetaState, defs: Defs, ids: readonly string[]): MetaState {
  const perks = { ...meta.perks }
  for (const id of ids) perks[id] = defs.perks?.find((p) => p.id === id)?.costs.length ?? 0
  return { ...meta, perks, activeRules: [...ids] }
}

export type MetaSeed = {
  /** The base seed (journey-N); run k plays on runSeed(base, k). */
  base: string
  /** One result per run played (run 1 first). */
  runs: JourneyResult[]
  /** Points earned by each franchised run (the last run is not franchised). */
  earned: FranchisePoints[]
  /** Perk ids bought after each franchised run. */
  bought: string[][]
  /** Points left unspent after each franchise. */
  left: number[]
  /** The library after each franchise: the run number saved in each slot (null = empty). */
  library: (number | null)[][]
  /** The run whose kitchen starts the next run after each franchise (null: none, or the perk is not owned). */
  startedWith: (number | null)[]
  /** The prestige tier each run was played at (0 without `--prestige`). */
  tiers: number[]
  /** The franchise points each run is worth (with its tier's prestige bonus), the last run included. */
  runFp: number[]
  /** Why a run could not be franchised (the chain end screen was not reached), or null. */
  problem: string | null
}

export type MetaOptions = PlayerOptions & { seeds: number; runs: number; seedPrefix?: string; starterKit?: boolean; kitOnly?: boolean; rule?: string; prestige?: boolean; startTier?: number }

/** One seed: play run 1 (chain on), franchise, spend, play run 2 (and 3). */
/**
 * `--start-tier N`: a meta that already stands at prestige tier N (no points, no perks) with one synthetic history run played at
 * N, so `rankUp` from N stays valid. Run 1 then uses it too and is played at tier N (measurement only).
 */
export function startTierMeta(tier: number): MetaState {
  const meta = emptyMeta()
  return { ...meta, prestige: tier, history: [{ run: 0, seed: 'start-tier', days: 0, profit: 0, chainProfit: 0, points: 0, prestige: tier }] }
}

export function runMetaSeed(defs: Defs, base: string, opts: PlayerOptions, runs: number, order: string[] = SPEND_ORDER, rules: readonly string[] = [], prestige = false, startTier = 0): MetaSeed {
  let meta = startTier > 0 ? startTierMeta(startTier) : emptyMeta()
  const out: MetaSeed = { base, runs: [], earned: [], bought: [], left: [], library: [], startedWith: [], tiers: [], runFp: [], problem: null }
  for (let run = 1; run <= runs; run += 1) {
    const r = runJourney(defs, base, { ...opts, chain: true, meta: run === 1 && startTier === 0 ? undefined : meta })
    out.runs.push(r)
    out.tiers.push(run === 1 && startTier === 0 ? 0 : prestigeOf(meta))
    out.runFp.push(franchisePoints(r.state, defs).total)
    if (run === runs) break
    // Library policy: the run's kitchen goes into the first free slot (a full library stays as it is); the next run
    // starts with the most recently saved kitchen (the default choice).
    const free = libraryOf(meta).findIndex((e) => e === null)
    const rec = recordFranchise(meta, r.state, defs, { saveSlot: free < 0 ? null : free })
    if (!rec.ok) {
      out.problem = `run ${run}: ${rec.reason}`
      break
    }
    out.earned.push(franchisePoints(r.state, defs))
    let booked = rec.meta
    if (prestige) {
      const up = rankUp(booked, defs)
      if (up.ok) booked = up.meta
    }
    const spent = spendPoints(booked, defs, order)
    meta = rules.length === 0 ? spent.meta : grantRules(spent.meta, defs, rules)
    out.bought.push(spent.bought)
    out.left.push(meta.points)
    const lib = libraryOf(meta)
    out.library.push(lib.map((e) => e?.run ?? null))
    const kit = (meta.perks.starterKit ?? 0) > 0 ? activeKitOf(meta) : undefined
    out.startedWith.push(lib.find((e) => e !== null && e.kit === kit)?.run ?? null)
  }
  return out
}

export function runMetaSet(defs: Defs, opts: MetaOptions): MetaSeed[] {
  const prefix = opts.seedPrefix ?? 'journey'
  const result: MetaSeed[] = []
  const order = spendOrderOf(opts)
  const rules = opts.rule === undefined ? [] : [opts.rule]
  for (let i = 1; i <= opts.seeds; i += 1) result.push(runMetaSeed(defs, `${prefix}-${i}`, opts, opts.runs, order, rules, opts.prestige === true, opts.startTier ?? 0))
  return result
}

function spendOrderOf(opts: Pick<MetaOptions, 'starterKit' | 'kitOnly'>): string[] {
  return opts.kitOnly === true ? KIT_ONLY_ORDER : opts.starterKit === false ? SPEND_ORDER : KIT_SPEND_ORDER
}

const pad = (s: string, n: number): string => s.padStart(n)

/** FP per seed with its parts, the perks bought and the points left, then the medians. */
export function formatMetaPoints(sets: MetaSeed[]): string[] {
  const lines = ['franchise points after run 1 (chain / earnings / speed / reputation), perks bought, points left']
  for (const s of sets) {
    const e = s.earned[0]
    if (e === undefined) {
      lines.push(`${s.base.padEnd(12)}${s.problem ?? 'not franchised'}`)
      continue
    }
    const parts = e.parts.map((p) => String(p.points)).join('/')
    lines.push(`${s.base.padEnd(12)}${pad(String(e.total), 3)} FP (${parts})  bought ${s.bought[0].join(', ') || 'nothing'}; left ${s.left[0]}`)
  }
  const totals = sets.flatMap((s) => (s.earned[0] === undefined ? [] : [s.earned[0].total])).sort((a, b) => a - b)
  if (totals.length > 0) {
    const spent = sets.flatMap((s) => (s.earned[0] === undefined ? [] : [s.earned[0].total - s.left[0]])).sort((a, b) => a - b)
    const mid = (v: number[]): number => v[Math.floor((v.length - 1) / 2)]
    lines.push(`FP earned: median ${mid(totals)}, min ${totals[0]}, max ${totals[totals.length - 1]}; points spent: median ${mid(spent)}, min ${spent[0]}, max ${spent[spent.length - 1]}`)
  }
  return lines
}

/** Per seed and franchise: the library slots (run numbers) and which run's kitchen the next run starts with. */
export function formatMetaLibrary(sets: MetaSeed[]): string[] {
  const lines = ['blueprint library after each franchise (run number in each of the slots, - = empty), kitchen the next run starts with']
  for (const s of sets) {
    const parts = s.library.map((slots, k) => {
      const used = s.startedWith[k]
      return `after run ${k + 1}: [${slots.map((r) => (r === null ? '-' : String(r))).join(' ')}] -> run ${k + 2} ${used === null ? 'starts empty' : `starts with run ${used}`}`
    })
    lines.push(`${s.base.padEnd(12)}${parts.length === 0 ? (s.problem ?? 'not franchised') : parts.join('; ')}`)
  }
  return lines
}

/** Median of the non-null values, or null. */
function medianOf(values: (number | null)[]): number | null {
  const v = values.filter((x): x is number => x !== null).sort((a, b) => a - b)
  return v.length === 0 ? null : v[Math.floor((v.length - 1) / 2)]
}

/** Run k medians: restaurant end screen day, chain end screen day, total days played. */
export function formatMetaMedians(sets: MetaSeed[], runs: number): string[] {
  const lines: string[] = []
  for (let k = 0; k < runs; k += 1) {
    const rs = sets.flatMap((s) => (s.runs[k] === undefined ? [] : [s.runs[k]]))
    const fmt = (v: number | null): string => (v === null ? '-' : String(v))
    lines.push(
      `run ${k + 1} medians over ${rs.length} seeds: restaurant end screen day ${fmt(medianOf(rs.map((r) => r.wonDay)))}, ` +
        `chain end screen day ${fmt(medianOf(rs.map((r) => r.chainDay)))}, total days ${fmt(medianOf(rs.map((r) => r.days.length)))}`,
    )
  }
  return lines
}


/** Median of the non-null values rounded down, as text ("-" when there are none). */
const medText = (values: (number | null)[]): string => {
  const m = medianOf(values)
  return m === null ? '-' : String(m)
}

/** Days of a run that lost money (flagship profit plus the branch nets below zero). */
function lossDays(r: JourneyResult): number {
  return r.days.filter((d) => d.profit + d.branchNets.reduce((a, b) => a + b, 0) < 0).length
}

/**
 * `--prestige`: one block per run number: the tiers the runs were played at, then medians (FP earned, chain end screen day, loss
 * days, maximum chain day, seeds that reached the chain end screen) for all seeds and split by tier, so a tier run reads against
 * the same run number without prestige (run the command without `--prestige` for that).
 */
export function formatMetaPrestige(sets: MetaSeed[], runs: number, defs: Defs): string[] {
  const lines = ['prestige tiers: per run number, the tier each seed played at and the medians by tier']
  for (let k = 0; k < runs; k += 1) {
    const rows = sets.flatMap((s) => (s.runs[k] === undefined ? [] : [{ r: s.runs[k], tier: s.tiers[k] ?? 0, fp: s.runFp[k] ?? null }]))
    const tiers = [...new Set(rows.map((x) => x.tier))].sort((a, b) => a - b)
    const count = tiers.map((t) => `tier ${t}: ${rows.filter((x) => x.tier === t).length}`).join(', ')
    lines.push(`run ${k + 1} (${count})`)
    for (const t of [null, ...tiers]) {
      const sel = rows.filter((x) => t === null || x.tier === t)
      if (sel.length === 0) continue
      const chain = sel.flatMap((x) => (x.r.chainDay === null ? [] : [x.r.chainDay]))
      lines.push(
        `  ${t === null ? 'all  ' : `tier ${t}`}  seeds ${sel.length}  chain reached ${chain.length}/${sel.length}  chain end screen day median ${medText(chain)} max ${chain.length === 0 ? '-' : Math.max(...chain)}  ` +
          `FP earned median ${medText(sel.map((x) => x.fp))}  loss days ${sel.reduce((n, x) => n + lossDays(x.r), 0)}`,
      )
    }
    // The 4th branch (open at tier 2 and up only): how many seeds opened it, on which day, and its nights against its rent.
    for (const t of tiers.filter((x) => x >= 2)) {
      const sel = rows.filter((x) => x.tier === t)
      const fourth = sel.filter((x) => x.r.branchDay[3] != null)
      const nets = fourth.flatMap((x) => x.r.days.flatMap((d) => (d.branchNets.length > 3 ? [d.branchNets[3]] : [])))
      const rents = fourth.flatMap((x) => {
        const b = x.r.state.branches?.[3]
        const area = (defs.branchAreas ?? []).find((a) => a.id === b?.areaId)
        return area === undefined ? [] : [scaledRent({ prestige: t }, defs, area.rent)]
      })
      const days = fourth.flatMap((x) => (x.r.branchDay[3] == null ? [] : [x.r.branchDay[3]]))
      const costs = fourth.flatMap((x) => {
        const day = x.r.days.find((d) => d.day === x.r.branchDay[3])
        return day === undefined ? [] : [day.branchSpent]
      })
      const costMed = medianOf(costs)
      const netMed = medianOf(nets)
      lines.push(
        `  tier ${t} 4th branch: opened ${fourth.length}/${sel.length}  day median ${medText(days)}  nightly net after rent median ${nets.length === 0 ? '-' : formatMoney(medianOf(nets) ?? 0)} (${nets.length} nights, min ${nets.length === 0 ? '-' : formatMoney(Math.min(...nets))})  rent median ${rents.length === 0 ? '-' : formatMoney(medianOf(rents) ?? 0)}  opening cost median ${costMed === null ? '-' : formatMoney(costMed)} (payback ${costMed === null || netMed === null || netMed <= 0 ? '-' : (costMed / netMed).toFixed(1)} nights)  chain end screen day (those seeds) median ${medText(fourth.flatMap((x) => (x.r.chainDay === null ? [] : [x.r.chainDay])))}`,
      )
    }
  }
  return lines
}


// ---- House rule comparison (`--rule-compare`) ------------------------------------------------------

/** The pair measured together besides each rule alone. */
export const RULE_PAIR = ['coldRoom', 'nightShelf']

export type RuleVariant = {
  /** "baseline", a rule id, or the pair joined with "+". */
  id: string
  rules: string[]
  /** Run 2 of each seed, in seed order. */
  runs: JourneyResult[]
}

/** The variants of the comparison: baseline, each rule perk of the defs, and the pair. */
export function ruleVariants(defs: Defs): { id: string; rules: string[] }[] {
  const singles = (defs.perks ?? []).filter(isRulePerk).map((p) => ({ id: p.id, rules: [p.id] }))
  return [{ id: 'baseline', rules: [] }, ...singles, { id: RULE_PAIR.join('+'), rules: [...RULE_PAIR] }]
}

/** Run 1 once per seed, then run 2 (same run-2 seed, same spend) once per variant. */
export function runRuleCompare(defs: Defs, opts: Omit<MetaOptions, 'runs' | 'rule'>): RuleVariant[] {
  const prefix = opts.seedPrefix ?? 'journey'
  const order = spendOrderOf(opts)
  const variants: RuleVariant[] = ruleVariants(defs).map((v) => ({ ...v, runs: [] }))
  for (let i = 1; i <= opts.seeds; i += 1) {
    const base = `${prefix}-${i}`
    const first = runJourney(defs, base, { ...opts, chain: true, meta: undefined })
    const rec = recordFranchise(emptyMeta(), first.state, defs, { saveSlot: 0 })
    if (!rec.ok) continue
    const spent = spendPoints(rec.meta, defs, order).meta
    for (const v of variants) {
      const meta = v.rules.length === 0 ? spent : grantRules(spent, defs, v.rules)
      v.runs.push(runJourney(defs, base, { ...opts, chain: true, meta }))
    }
  }
  return variants
}

export type RuleStats = {
  seeds: number
  /** Runs that reached the chain end screen. */
  chainReached: number
  restaurantDay: number | null
  chainDay: number | null
  chainDayMean: number | null
  fp: number | null
  /** Items spoiled during service (not those left at close), per day played. */
  spoiledPerDay: number
  /** Items thrown away at close, per day played. */
  overnightPerDay: number
  /** Ingredient cost as a percent of sales, over all days. */
  costOfSales: number
  /** Sales in cents per day played. */
  salesPerDay: number
  /** Trend dishes served per day that had a trend. */
  trendServedPerDay: number
  /** Critic visits and how many were lost, per run (mean); final reputation (median). */
  criticsPerRun: number
  criticsLostPerRun: number
  /** Served critics with 4+ stars per run (mean): the write-ups a Press pass run earns. */
  writeUpsPerRun: number
  finalRep: number | null
}

export function ruleStats(runs: JourneyResult[]): RuleStats {
  const days = runs.flatMap((r) => r.days)
  const sum = (f: (d: (typeof days)[number]) => number): number => days.reduce((n, d) => n + f(d), 0)
  const per = (n: number, of: number): number => (of === 0 ? 0 : n / of)
  const chainDays = runs.flatMap((r) => (r.chainDay === null ? [] : [r.chainDay]))
  return {
    seeds: runs.length,
    chainReached: chainDays.length,
    restaurantDay: medianOf(runs.map((r) => r.wonDay)),
    chainDay: medianOf(runs.map((r) => r.chainDay)),
    chainDayMean: chainDays.length === 0 ? null : chainDays.reduce((a, b) => a + b, 0) / chainDays.length,
    fp: medianOf(runs.map((r) => franchisePoints(r.state).total)),
    spoiledPerDay: per(sum((d) => d.wasteSpoiled - d.wasteOvernight), days.length),
    overnightPerDay: per(sum((d) => d.wasteOvernight), days.length),
    costOfSales: per(100 * sum((d) => d.ingredientCost), sum((d) => d.sales)),
    salesPerDay: per(sum((d) => d.sales), days.length),
    trendServedPerDay: per(sum((d) => d.trendServed), days.filter((d) => d.trend !== null).length),
    criticsPerRun: per(days.filter((d) => d.critic !== null).length, runs.length),
    criticsLostPerRun: per(days.filter((d) => d.critic !== null && !d.critic.served).length, runs.length),
    writeUpsPerRun: per(days.filter((d) => d.critic !== null && d.critic.served && d.critic.stars >= RULE_WRITEUP_MIN_STARS).length, runs.length),
    finalRep: medianOf(runs.map((r) => reputationOf(r.state))),
  }
}

const show = (v: number | null, digits = 0): string => (v === null ? '-' : v.toFixed(digits))

/** "x (base y, +z%)" */
function versus(value: number, base: number, digits: number): string {
  const change = base === 0 ? '' : `, ${value >= base ? '+' : ''}${Math.round(((value - base) * 100) / base)}%`
  return `${value.toFixed(digits)} (base ${base.toFixed(digits)}${change})`
}

/** The rule's own metric against the baseline. */
function ownMetric(rule: string, s: RuleStats, base: RuleStats): string {
  switch (rule) {
    case 'coldRoom':
      return `spoiled in service/day ${versus(s.spoiledPerDay, base.spoiledPerDay, 2)}`
    case 'nightShelf':
      return `left at close/day ${versus(s.overnightPerDay, base.overnightPerDay, 2)}`
    case 'supplier':
      return `ingredient cost % of sales ${versus(s.costOfSales, base.costOfSales, 1)}`
    case 'trendsetter':
      return `sales/day ${versus(s.salesPerDay / 100, base.salesPerDay / 100, 2)}`
    case 'pressPass':
      return `sales/day ${versus(s.salesPerDay / 100, base.salesPerDay / 100, 2)}; write-ups/run ${show(s.writeUpsPerRun, 2)}`
    default:
      return '-'
  }
}

/** One row per variant (days, points, own metric), then every metric of every variant. */
export function formatRuleCompare(variants: RuleVariant[]): string[] {
  const stats = variants.map((v) => ({ v, s: ruleStats(v.runs) }))
  const base = stats.find((x) => x.v.rules.length === 0)?.s
  if (base === undefined) return []
  const lines = [
    `house rules in run 2 over ${base.seeds} seeds (medians; same run-2 seed and spend; rules free at top level)`,
    `${'variant'.padEnd(22)}${pad('restaurant', 11)}${pad('chain', 7)}${pad('mean', 7)}${pad('reached', 9)}${pad('FP', 5)}  own metric`,
  ]
  for (const { v, s } of stats) {
    const own = v.rules.length === 0 ? '-' : v.rules.map((r) => ownMetric(r, s, base)).join('; ')
    lines.push(
      `${v.id.padEnd(22)}${pad(show(s.restaurantDay), 11)}${pad(show(s.chainDay), 7)}${pad(show(s.chainDayMean, 1), 7)}${pad(`${s.chainReached}/${s.seeds}`, 9)}${pad(show(s.fp), 5)}  ${own}`,
    )
  }
  lines.push(
    'all metrics (per day: spoiled in service, left at close, trend served; cost % of sales; per run: critics, lost; final reputation)',
    `${'variant'.padEnd(22)}${pad('spoiled', 9)}${pad('atClose', 9)}${pad('cost%', 7)}${pad('trend', 7)}${pad('critics', 9)}${pad('lost', 6)}${pad('rep', 6)}`,
  )
  for (const { v, s } of stats) {
    lines.push(
      `${v.id.padEnd(22)}${pad(s.spoiledPerDay.toFixed(2), 9)}${pad(s.overnightPerDay.toFixed(2), 9)}${pad(s.costOfSales.toFixed(1), 7)}${pad(s.trendServedPerDay.toFixed(2), 7)}${pad(s.criticsPerRun.toFixed(2), 9)}${pad(s.criticsLostPerRun.toFixed(2), 6)}${pad(show(s.finalRep, 2), 6)}`,
    )
  }
  return lines
}


// ---- Scripted player buys rules (`--spend-compare`) -----------------------------------------------

export type RuleSpend = {
  meta: MetaState
  /** Every perk level bought, in order. */
  bought: string[]
  /** The rules bought (and switched on), in order; at most RULE_SLOTS. */
  rules: string[]
  /** Points spent on rule perks. */
  ruleSpent: number
}

/** Points still needed to take a perk to its top level (0 when there); null for an unknown perk. */
function topCostLeft(meta: MetaState, defs: Defs, id: string): number | null {
  const perk = defs.perks?.find((p) => p.id === id)
  if (perk === undefined) return null
  return perk.costs.slice(meta.perks[id] ?? 0).reduce((a, b) => a + b, 0)
}

/**
 * Rule-aware spend: the starter kitchen first, then each wanted rule perk in the given order taken to its top level
 * when all its levels are affordable (otherwise skipped), at most RULE_SLOTS rules; the bought rules are switched on
 * (chooseRules); the leftover is spent in the old order (seedMoney, goodName, biggerStall). Nothing is free.
 */
export function spendWithRules(meta: MetaState, defs: Defs, wanted: readonly string[], leftover: string[] = SPEND_ORDER): RuleSpend {
  const first = spendPoints(meta, defs, KIT_ONLY_ORDER)
  let current = first.meta
  const bought = [...first.bought]
  const rules: string[] = []
  const pointsBeforeRules = current.points
  for (const id of wanted) {
    if (rules.length >= RULE_SLOTS || rules.includes(id)) continue
    const perk = defs.perks?.find((p) => p.id === id)
    if (perk === undefined || !isRulePerk(perk)) continue
    const need = topCostLeft(current, defs, id)
    if (need === null || need === 0 || need > current.points) continue
    let next = current
    const levels: string[] = []
    while (topCostLeft(next, defs, id) !== 0) {
      const r = buyPerk(next, defs, id)
      if (!r.ok) break
      next = r.meta
      levels.push(id)
    }
    if (topCostLeft(next, defs, id) !== 0) continue
    current = next
    bought.push(...levels)
    rules.push(id)
  }
  const ruleSpent = pointsBeforeRules - current.points
  if (rules.length > 0) {
    const chosen = chooseRules(current, defs, rules)
    if (chosen.ok) current = chosen.meta
  }
  const rest = spendPoints(current, defs, leftover)
  return { meta: rest.meta, bought: [...bought, ...rest.bought], rules, ruleSpent }
}

/** Share of the food spoiled in service that Cold room saves (measured: -62% spoiled in service, plan 2026-12-01 "Step 5" table). */
export const NEED_COLD_ROOM_SAVED = 0.6
/** Share of the food left at close that Night shelf saves (measured: -76% left at close, plan 2026-12-01 "Step 5" table). */
export const NEED_NIGHT_SHELF_SAVED = 0.75

/** Mean pantry cost in cents of the raw items of the defs (the price of one wasted ingredient, approximated). */
function averageIngredientCost(defs: Defs): number {
  const costs = Object.values(defs.items).flatMap((i) => (i.kind === 'raw' && i.cost !== undefined ? [i.cost] : []))
  return costs.length === 0 ? 0 : costs.reduce((a, b) => a + b, 0) / costs.length
}

/**
 * What each rule would have earned per restaurant day in the given run-1 days, in cents per franchise point of its price
 * (all levels). Only restaurant-tier days count. Rules without a score formula, or with no restaurant day, score 0.
 */
export function ruleNeeds(days: readonly DayLog[], defs: Defs): Record<string, number> {
  const restaurant = days.filter((d) => d.tier === 'restaurant')
  const n = restaurant.length
  const perDay = (f: (d: DayLog) => number): number => (n === 0 ? 0 : restaurant.reduce((a, d) => a + f(d), 0) / n)
  const unit = averageIngredientCost(defs)
  const writeUps = restaurant.filter((d) => d.critic !== null && d.critic.served && d.critic.stars >= RULE_WRITEUP_MIN_STARS).length
  const money: Record<string, number> = {
    coldRoom: perDay((d) => d.wasteSpoiled - d.wasteOvernight) * unit * NEED_COLD_ROOM_SAVED,
    nightShelf: perDay((d) => d.wasteOvernight) * unit * NEED_NIGHT_SHELF_SAVED,
    supplier: perDay((d) => d.ingredientCost) * ((100 - RULE_SUPPLIER_PERCENT) / 100),
    trendsetter: perDay((d) => (d.trend === null ? 0 : d.trendServed * (defs.dishes[d.trend]?.refPrice ?? 0))) * (RULE_TREND_BONUS_PERCENT / 100),
    pressPass: n === 0 ? 0 : perDay((d) => d.sales) * (RULE_WRITEUP_PERCENT / 100) * (writeUps / n),
  }
  const out: Record<string, number> = {}
  for (const id of ruleIdsOf(defs)) out[id] = (money[id] ?? 0) / Math.max(1, totalCostOf(defs, id))
  return out
}

/** All scored rule ids, best score first (ties: the order of `needs`, which ruleNeeds builds in defs order). spendWithRules takes the first two it can afford. */
export function needRules(needs: Record<string, number>): string[] {
  return Object.keys(needs)
    .map((id, i) => ({ id, i, score: needs[id] }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map((x) => x.id)
}

/** Rule-aware spend with the two best-scoring affordable rules (kit first, leftover the old way). */
export function spendByNeed(meta: MetaState, defs: Defs, needs: Record<string, number>): RuleSpend {
  return spendWithRules(meta, defs, needRules(needs))
}

export type SpendPolicy = {
  /** Display id: "current", "kit+coldRoom", ... */
  id: string
  /** The rules wanted, in order (empty: the current policy, no rule is bought, unless `need`). */
  rules: string[]
  /** True: the rules are chosen per seed from that seed's run-1 days (ruleNeeds); `rules` stays empty. */
  need?: boolean
}

export type SpendPolicyRun = SpendPolicy & {
  /** Run 2 of each seed, in seed order. */
  runs: JourneyResult[]
  /** Points spent on rules, points left after the spend, and the rules bought, per run in seed order. */
  ruleSpent: number[]
  left: number[]
  boughtRules: string[][]
  /** The need policy only: the rule scores (cents per day per FP) of each seed, in seed order. */
  needs: Record<string, number>[]
}

const ruleIdsOf = (defs: Defs): string[] => (defs.perks ?? []).filter(isRulePerk).map((p) => p.id)
const totalCostOf = (defs: Defs, id: string): number => (defs.perks?.find((p) => p.id === id)?.costs ?? []).reduce((a, b) => a + b, 0)

/** The two cheapest rules by total price (ties: defs order). */
export function cheapestPair(defs: Defs): string[] {
  const ids = ruleIdsOf(defs)
  return ids
    .map((id, i) => ({ id, i, cost: totalCostOf(defs, id) }))
    .sort((a, b) => a.cost - b.cost || a.i - b.i)
    .slice(0, RULE_SLOTS)
    .map((x) => x.id)
}

/** The pair that won the first spend comparison (2026-12-04), kept as a fixed policy so later price changes do not hide it. */
const PREVIOUS_BEST_PAIR = ['trendsetter', 'pressPass']

/** Policies of the first pass: the current one, kit + each rule alone, kit + the two cheapest rules, and the previous best pair. */
export function spendPolicies(defs: Defs): SpendPolicy[] {
  const pair = cheapestPair(defs)
  const ids = ruleIdsOf(defs)
  const out: SpendPolicy[] = [
    { id: 'current', rules: [] },
    ...ids.map((id) => ({ id: `kit+${id}`, rules: [id] })),
    { id: `kit+${pair.join('+')} (cheapest)`, rules: pair },
  ]
  const same = PREVIOUS_BEST_PAIR.every((id) => pair.includes(id))
  if (!same && PREVIOUS_BEST_PAIR.every((id) => ids.includes(id))) out.push({ id: `kit+${PREVIOUS_BEST_PAIR.join('+')} (previous best)`, rules: [...PREVIOUS_BEST_PAIR] })
  return out
}

type Rankable = { chainDay: number | null; chainDayMean: number | null; fp: number | null }

/** Negative when a finishes the chain sooner than b: median chain day, then mean day, then more FP. */
export function compareFinish(a: Rankable, b: Rankable): number {
  const k = (v: number | null): number => (v === null ? Infinity : v)
  const d = k(a.chainDay) - k(b.chainDay)
  if (d !== 0 && !Number.isNaN(d)) return d
  const m = k(a.chainDayMean) - k(b.chainDayMean)
  if (m !== 0 && !Number.isNaN(m)) return m
  return (b.fp ?? 0) - (a.fp ?? 0)
}

/** The best pair: the two best single rules by compareFinish (the single-rule policies are those with one rule). */
export function bestPair(policies: SpendPolicyRun[]): string[] {
  const singles = policies
    .filter((p) => p.need !== true && p.rules.length === 1)
    .map((p) => ({ id: p.rules[0], s: ruleStats(p.runs) }))
    .sort((a, b) => compareFinish(a.s, b.s))
  return singles.slice(0, RULE_SLOTS).map((x) => x.id)
}

/**
 * Run 1 once per seed, then run 2 on the same seed and the same post-franchise meta once per policy; only the spend
 * differs. The last policy is the best pair found by the first pass.
 */
export function runSpendCompare(defs: Defs, opts: Omit<MetaOptions, 'runs' | 'rule'>): SpendPolicyRun[] {
  const prefix = opts.seedPrefix ?? 'journey'
  const fresh = (p: SpendPolicy): SpendPolicyRun => ({ ...p, runs: [], ruleSpent: [], left: [], boughtRules: [], needs: [] })
  const policies: SpendPolicyRun[] = [...spendPolicies(defs), { id: 'kit+best by need', rules: [], need: true }].map(fresh)
  const franchised: { base: string; meta: MetaState; needs: Record<string, number> }[] = []
  const play = (p: SpendPolicyRun, base: string, meta: MetaState, needs: Record<string, number>): void => {
    if (p.need === true) p.needs.push(needs)
    const spent =
      p.need === true
        ? spendByNeed(meta, defs, needs)
        : p.rules.length === 0
          ? { meta: spendPoints(meta, defs, KIT_SPEND_ORDER).meta, ruleSpent: 0, rules: [] as string[] }
          : spendWithRules(meta, defs, p.rules)
    p.runs.push(runJourney(defs, base, { ...opts, chain: true, meta: spent.meta }))
    p.ruleSpent.push(spent.ruleSpent)
    p.left.push(spent.meta.points)
    p.boughtRules.push(spent.rules)
  }
  for (let i = 1; i <= opts.seeds; i += 1) {
    const base = `${prefix}-${i}`
    const first = runJourney(defs, base, { ...opts, chain: true, meta: undefined })
    const rec = recordFranchise(emptyMeta(), first.state, defs, { saveSlot: 0 })
    if (!rec.ok) continue
    const needs = ruleNeeds(first.days, defs)
    franchised.push({ base, meta: rec.meta, needs })
    for (const p of policies) play(p, base, rec.meta, needs)
  }
  const pair = bestPair(policies)
  const best: SpendPolicyRun = { id: `kit+${pair.join('+')} (best pair)`, rules: pair, runs: [], ruleSpent: [], left: [], boughtRules: [], needs: [] }
  for (const f of franchised) play(best, f.base, f.meta, f.needs)
  return [...policies, best]
}

/** Rule perks bought, counted over the seeds: "coldRoom 12, nightShelf 3" or "-". */
export function countRules(boughtRules: string[][]): string {
  const counts = new Map<string, number>()
  for (const list of boughtRules) for (const id of list) counts.set(id, (counts.get(id) ?? 0) + 1)
  return counts.size === 0 ? '-' : [...counts].map(([id, n]) => `${id} ${n}`).join(', ')
}

/** One row per policy, then the verdict line. */
export function formatSpendCompare(policies: SpendPolicyRun[]): string[] {
  const rows = policies.map((p) => ({ p, s: ruleStats(p.runs) }))
  const current = rows.find((r) => r.p.rules.length === 0 && r.p.need !== true)
  if (current === undefined) return []
  const lines = [
    `scripted player buys rules in run 2 over ${current.s.seeds} seeds (medians; same run-2 seed and run-1 state; only the spend differs; kit first, leftover seedMoney, goodName, biggerStall)`,
    `${'policy'.padEnd(40)}${pad('restaurant', 11)}${pad('chain', 7)}${pad('mean', 7)}${pad('reached', 9)}${pad('FP', 5)}${pad('sales/day', 11)}${pad('rulePts', 9)}${pad('left', 6)}  rules bought`,
  ]
  for (const { p, s } of rows) {
    lines.push(
      `${p.id.padEnd(40)}${pad(show(s.restaurantDay), 11)}${pad(show(s.chainDay), 7)}${pad(show(s.chainDayMean, 1), 7)}${pad(`${s.chainReached}/${s.seeds}`, 9)}${pad(show(s.fp), 5)}${pad(`$${(s.salesPerDay / 100).toFixed(2)}`, 11)}${pad(show(medianOf(p.ruleSpent)), 9)}${pad(show(medianOf(p.left)), 6)}  ${countRules(p.boughtRules)}`,
    )
  }
  const needRow = rows.find((r) => r.p.need === true)
  if (needRow !== undefined) {
    lines.push('rules picked by need per seed (scores: cents per restaurant day per franchise point, best first):')
    needRow.p.needs.forEach((needs, i) => {
      const scores = needRules(needs).map((id) => `${id} ${needs[id].toFixed(1)}`).join(', ')
      lines.push(`  seed ${i + 1}: ${(needRow.p.boughtRules[i] ?? []).join('+') || 'none'}  [${scores}]`)
    })
  }
  const ranked = [...rows].sort((a, b) => compareFinish(a.s, b.s))
  const fastest = ranked[0]
  const ruleBest = ranked.find((r) => r.p.rules.length > 0 || r.p.need === true)
  const beats = ruleBest !== undefined && compareFinish(ruleBest.s, current.s) < 0
  const day = (s: RuleStats): string => `chain day median ${show(s.chainDay)}, mean ${show(s.chainDayMean, 1)}`
  lines.push(
    `verdict: fastest ${fastest.p.id} (${day(fastest.s)}); ` +
      (ruleBest === undefined
        ? 'no rule policy was played'
        : beats
          ? `rule policy beats the current seed-money + good-name policy (${day(current.s)}): ${ruleBest.p.id}`
          : `no rule policy beats the current seed-money + good-name policy (${day(current.s)}); best rule policy ${ruleBest.p.id} (${day(ruleBest.s)})`),
  )
  return lines
}
