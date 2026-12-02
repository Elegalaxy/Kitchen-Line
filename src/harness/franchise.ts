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

import { RULE_WRITEUP_MIN_STARS } from '../sim/constants.ts'
import { reputationOf } from '../sim/customers.ts'
import { activeKitOf, buyPerk, emptyMeta, franchisePoints, libraryOf, perkCost, recordFranchise } from '../sim/franchise.ts'
import { isRulePerk } from '../sim/rules.ts'
import type { FranchisePoints } from '../sim/franchise.ts'
import type { Defs, MetaState } from '../sim/types.ts'
import { runJourney } from './player.ts'
import type { JourneyResult, PlayerOptions } from './player.ts'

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
  /** Why a run could not be franchised (the chain end screen was not reached), or null. */
  problem: string | null
}

export type MetaOptions = PlayerOptions & { seeds: number; runs: number; seedPrefix?: string; starterKit?: boolean; kitOnly?: boolean; rule?: string }

/** One seed: play run 1 (chain on), franchise, spend, play run 2 (and 3). */
export function runMetaSeed(defs: Defs, base: string, opts: PlayerOptions, runs: number, order: string[] = SPEND_ORDER, rules: readonly string[] = []): MetaSeed {
  let meta = emptyMeta()
  const out: MetaSeed = { base, runs: [], earned: [], bought: [], left: [], library: [], startedWith: [], problem: null }
  for (let run = 1; run <= runs; run += 1) {
    const r = runJourney(defs, base, { ...opts, chain: true, meta: run === 1 ? undefined : meta })
    out.runs.push(r)
    if (run === runs) break
    // Library policy: the run's kitchen goes into the first free slot (a full library stays as it is); the next run
    // starts with the most recently saved kitchen (the default choice).
    const free = libraryOf(meta).findIndex((e) => e === null)
    const rec = recordFranchise(meta, r.state, defs, { saveSlot: free < 0 ? null : free })
    if (!rec.ok) {
      out.problem = `run ${run}: ${rec.reason}`
      break
    }
    out.earned.push(franchisePoints(r.state))
    const spent = spendPoints(rec.meta, defs, order)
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
  for (let i = 1; i <= opts.seeds; i += 1) result.push(runMetaSeed(defs, `${prefix}-${i}`, opts, opts.runs, order, rules))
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
