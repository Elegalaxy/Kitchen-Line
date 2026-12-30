// Headless harness CLI (plan Step 13): runs a named layout for N days and prints [sim] lines.
// See USAGE in args.ts. This file only parses arguments, prints and times; the run logic is
// in run.ts. It is the one place wall-clock time is allowed (--speedtest).
// May import src/sim and src/content only; never src/ui or src/persist.

import { DEFS } from '../content/index.ts'
import { DAY_TICKS } from '../sim/constants.ts'
import { USAGE, parseArgs } from './args.ts'
import { formatMetaLibrary, formatMetaMedians, formatMetaPoints, formatMetaPrestige, formatRuleCompare, formatSpendCompare, runMetaSet, runRuleCompare, runSpendCompare } from './franchise.ts'
import { formatFailures, formatFryerLoad, formatJourneyDays, formatJourneyTable, runJourneySet } from './journey.ts'
import { formatRun, layoutNames, runDays } from './run.ts'
import type { RunResult } from './run.ts'
import type { JourneyResult } from './player.ts'

function fail(message: string): never {
  process.stderr.write(`error: ${message}\n${USAGE}\n`)
  process.exit(1)
}

const parsed = parseArgs(process.argv.slice(2), DEFS, layoutNames())
if (!parsed.ok) fail(parsed.error)
const options = parsed.options

if (options.mode === 'list') {
  console.log(`[sim] layouts: ${layoutNames().join(', ')}`)
  console.log(`[sim] dishes: ${Object.keys(DEFS.dishes).join(', ')}`)
} else if (options.mode === 'journey') {
  const interval = options.throttle ? 80 : 20
  const playerOptions = {
    cautious: options.cautious,
    maxDays: options.maxDays,
    sharedInterval: interval,
    secondFryer: options.fryer,
    pausePantries: options.pause,
    upgrades: options.upgrades,
    pass2: options.pass2,
    pro: options.pro,
    trendSupply: options.trend,
    seasonal: options.seasonal,
    drinks: options.drinks,
    catering: options.catering,
    pizza: options.pizza,
    pizzaForSoup: options.pizzaForSoup,
    pasta: options.pasta,
    sushi: options.sushi,
    dessert: options.dessert,
    away: options.away,
    dining: options.dining,
    managers: options.managers,
    chain: options.chain,
    startLayout: options.startLayout ?? undefined,
    starveCritics: options.starveCritics,
    fourthBranch: options.fourthBranch,
  }
  const header = `[journey] ${options.cautious ? 'cautious' : 'efficient'} player, shared-line pantry interval ${interval}, second fryer ${options.fryer}, pantry pause ${options.pause ? 'on' : 'off'}, upgrades ${options.upgrades ? 'on' : 'off'}, second pass ${options.pass2 ? 'on' : 'off'}, pro fryer ${options.pro ? 'on' : 'off'}, trend supply ${options.trend ? 'on' : 'off'}, seasonal ${options.seasonal ? 'on' : 'off'}, drinks ${options.drinks ? 'on' : 'off'}${options.catering ? ', catering on' : ''}${options.pizza ? (options.pizzaForSoup ? ', pizza replaces soup' : ', pizza on') : ''}${options.pasta ? ', pasta on' : ''}${options.sushi ? ', sushi on' : ''}${options.dessert ? ', dessert on' : ''}${options.away ? ', away pay on' : ''}${options.dining ? ', dining on' : ''}${options.managers ? ', managers on' : ''}${options.chain ? ', chain on' : ''}${options.startLayout === null ? '' : `, start layout ${options.startLayout}`}${options.starveCritics ? ', critics starved' : ''}, ${options.seeds} seeds, max ${options.maxDays} days`
  const printBlock = (results: JourneyResult[]): void => {
    for (const line of formatJourneyTable(results)) console.log(line)
    for (const line of formatFryerLoad(results)) console.log(line)
    for (const line of formatJourneyDays(results[options.example - 1])) console.log(line)
    const failures = formatFailures(results)
    console.log(`issues (rejected commands, dishes that sold 0): ${failures.length === 0 ? 'none' : ''}`)
    for (const line of failures) console.log(line)
  }
  if (options.spendCompare) {
    console.log(`${header}, spend comparison`)
    const policies = runSpendCompare(DEFS, { ...playerOptions, seeds: options.seeds })
    for (const line of formatSpendCompare(policies)) console.log(line)
    for (const p of policies) {
      const failures = formatFailures(p.runs)
      console.log(`issues ${p.id}: ${failures.length === 0 ? 'none' : failures.length}`)
      for (const line of failures) console.log(line)
    }
  } else if (options.ruleCompare) {
    console.log(`${header}, rule comparison`)
    const variants = runRuleCompare(DEFS, { ...playerOptions, seeds: options.seeds, starterKit: options.starterKit, kitOnly: options.kitOnly })
    for (const line of formatRuleCompare(variants)) console.log(line)
    for (const v of variants) {
      const failures = formatFailures(v.runs)
      console.log(`issues ${v.id}: ${failures.length === 0 ? 'none' : failures.length}`)
      for (const line of failures) console.log(line)
    }
  } else if (options.meta) {
    const rule = options.rule ?? undefined
    const sets = runMetaSet(DEFS, { ...playerOptions, seeds: options.seeds, runs: options.runs, starterKit: options.starterKit, kitOnly: options.kitOnly, rule, prestige: options.prestige, startTier: options.startTier })
    console.log(`${header}, meta: ${options.runs} runs per seed (spend policy: ${options.kitOnly ? 'only the starterKit perk' : `first affordable perk level in the order ${options.starterKit ? 'starterKit, ' : ''}seedMoney, goodName, biggerStall`}${rule === undefined ? '' : `; house rule ${rule} given free from run 2`}${options.prestige ? '; prestige tiers on (rank up first when affordable)' : ''}${options.startTier > 0 ? `; every run starts at prestige tier ${options.startTier}` : ''})`)
    for (let k = 0; k < options.runs; k += 1) {
      console.log(`=== run ${k + 1}${k === 0 ? '' : ` (seeds journey-N-run${k + 1}, perks from the earlier runs)`}`)
      printBlock(sets.flatMap((s) => (s.runs[k] === undefined ? [] : [s.runs[k]])))
    }
    console.log('=== franchise')
    for (const line of formatMetaPoints(sets)) console.log(line)
    for (const line of formatMetaLibrary(sets)) console.log(line)
    for (const line of formatMetaMedians(sets, options.runs)) console.log(line)
    if (options.prestige || options.startTier > 0) for (const line of formatMetaPrestige(sets, options.runs, DEFS)) console.log(line)
  } else {
    console.log(header)
    printBlock(
      runJourneySet(DEFS, {
        ...playerOptions,
        seeds: options.seeds,
      }),
    )
  }
} else {
  const start = performance.now()
  let result: RunResult
  try {
    result = runDays(DEFS, options)
  } catch (e) {
    fail(e instanceof Error ? e.message : String(e))
  }
  const elapsedMs = performance.now() - start
  for (const line of formatRun(result)) console.log(line)
  if (options.speedtest) {
    const ticks = options.days * DAY_TICKS
    const perSec = Math.round(ticks / (elapsedMs / 1000))
    console.log(`[sim] speedtest ticks=${ticks} ms=${elapsedMs.toFixed(1)} ticksPerSec=${perSec}`)
  }
}
