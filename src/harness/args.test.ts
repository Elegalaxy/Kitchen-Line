// Tests for the harness argument parser (plan Step 13): valid runs, defaults, and every
// validation failure the CLI turns into exit code 1.

import { describe, expect, it } from 'vitest'
import { DEFS } from '../content/index.ts'
import { parseArgs } from './args.ts'
import { layoutNames } from './run.ts'

const parse = (...argv: string[]) => parseArgs(argv, DEFS, layoutNames())

function errorOf(...argv: string[]): string {
  const r = parse(...argv)
  if (r.ok) throw new Error(`expected an error for ${argv.join(' ')}`)
  return r.error
}

describe('parseArgs', () => {
  it('parses a full run', () => {
    const r = parse('--layout', 'friesLine', '--seed', 'demo', '--days', '5', '--menu', 'fries:300,salad:450', '--speedtest')
    expect(r).toEqual({
      ok: true,
      options: {
        mode: 'run',
        layout: 'friesLine',
        seed: 'demo',
        days: 5,
        menu: [
          { dish: 'fries', price: 300 },
          { dish: 'salad', price: 450 },
        ],
        speedtest: true,
        pause: true,
      },
    })
  })

  it('menu and speedtest are optional', () => {
    const r = parse('--layout', 'friesLine', '--seed', 'a', '--days', '1')
    expect(r).toEqual({ ok: true, options: { mode: 'run', layout: 'friesLine', seed: 'a', days: 1, menu: undefined, speedtest: false, pause: true } })
  })

  it('--list needs nothing else', () => {
    expect(parse('--list')).toEqual({ ok: true, options: { mode: 'list' } })
  })

  it('rejects an unknown layout', () => {
    expect(errorOf('--layout', 'nope', '--seed', 'a', '--days', '1')).toContain('unknown layout')
  })

  it('rejects an unknown dish', () => {
    expect(errorOf('--layout', 'friesLine', '--seed', 'a', '--days', '1', '--menu', 'toast:300')).toContain('unknown dish')
  })

  it('rejects bad price formats', () => {
    for (const menu of ['fries', 'fries:', 'fries:3.50', 'fries:-5', 'fries:abc', 'fries:0', 'fries:300,', 'fries:1,fries:2']) {
      expect(errorOf('--layout', 'friesLine', '--seed', 'a', '--days', '1', '--menu', menu), menu).toMatch(/menu|price|twice/)
    }
  })

  it('rejects bad day counts', () => {
    for (const days of ['0', '-1', 'abc', '1.5', '101', '']) {
      expect(errorOf('--layout', 'friesLine', '--seed', 'a', '--days', days), days).toContain('--days')
    }
  })

  it('rejects an unknown flag, a missing value and missing required flags', () => {
    expect(errorOf('--bogus')).toContain('unknown flag')
    expect(errorOf('--layout', '--seed', 'a')).toContain('requires a value')
    expect(errorOf('--layout', 'friesLine', '--seed', 'a')).toContain('--days is required')
    expect(errorOf('--seed', 'a', '--days', '1')).toContain('--layout is required')
    expect(errorOf('--layout', 'friesLine', '--days', '1')).toContain('--seed is required')
  })

  it('parses journey mode with defaults and flags', () => {
    expect(parse('--journey')).toEqual({
      ok: true,
      options: { mode: 'journey', seeds: 20, cautious: false, throttle: true, upgrades: true, pass2: true, pro: true, trend: true, seasonal: true, drinks: true, catering: false, pizza: false, pizzaForSoup: false, pasta: false, sushi: false, dessert: false, away: false, dining: false, managers: false, fryer: 'auto', chain: true, maxDays: 60, example: 1, pause: true, meta: false, runs: 2, prestige: false, startTier: 0, fourthBranch: false, starterKit: true, kitOnly: false, rule: null, ruleCompare: false, spendCompare: false, startLayout: null, starveCritics: false },
    })
    expect(
      parse('--journey', '--seeds', '5', '--cautious', '--no-throttle', '--fryer', 'never', '--max-days', '15', '--example', '3'),
    ).toEqual({
      ok: true,
      options: { mode: 'journey', seeds: 5, cautious: true, throttle: false, upgrades: true, pass2: true, pro: true, trend: true, seasonal: true, drinks: true, catering: false, pizza: false, pizzaForSoup: false, pasta: false, sushi: false, dessert: false, away: false, dining: false, managers: false, fryer: 'never', chain: true, maxDays: 15, example: 3, pause: true, meta: false, runs: 2, prestige: false, startTier: 0, fourthBranch: false, starterKit: true, kitOnly: false, rule: null, ruleCompare: false, spendCompare: false, startLayout: null, starveCritics: false },
    })
  })

  it('--rule needs --meta and a rule perk; --rule-compare implies the journey and runs on its own', () => {
    const r = parse('--meta', '--rule', 'coldRoom')
    expect(r.ok && r.options.mode === 'journey' && [r.options.rule, r.options.ruleCompare]).toEqual(['coldRoom', false])
    expect(errorOf('--rule', 'coldRoom')).toContain('--meta')
    expect(errorOf('--meta', '--rule', 'seedMoney')).toContain('--rule')
    expect(errorOf('--meta', '--rule', 'ghost')).toContain('coldRoom, nightShelf, supplier, trendsetter, pressPass')
    expect(errorOf('--meta', '--rule')).toContain('--rule')
    const c = parse('--rule-compare', '--seeds', '4')
    expect(c.ok && c.options.mode === 'journey' && [c.options.ruleCompare, c.options.seeds, c.options.chain]).toEqual([true, 4, true])
    expect(errorOf('--rule-compare', '--meta')).toContain('--rule-compare')
    expect(errorOf('--rule-compare', '--no-chain')).toContain('--rule-compare')
  })
  it('--start-layout takes a fries layout and only works with the journey', () => {
    const c = parse('--journey', '--start-layout', 'friesSaladLine')
    expect(c.ok && c.options.mode === 'journey' && c.options.startLayout).toBe('friesSaladLine')
    expect(errorOf('--journey', '--start-layout', 'soupLine')).toContain('--start-layout must be one of friesLine, friesSaladLine')
    expect(errorOf('--journey', '--start-layout')).toContain('--start-layout')
    expect(errorOf('--layout', 'friesLine', '--seed', 'a', '--days', '1', '--start-layout', 'friesLine')).toContain('--start-layout needs --journey')
  })

  it('--starve-critics only works with the journey', () => {
    const c = parse('--journey', '--starve-critics')
    expect(c.ok && c.options.mode === 'journey' && c.options.starveCritics).toBe(true)
    expect(errorOf('--layout', 'friesLine', '--seed', 'a', '--days', '1', '--starve-critics')).toContain('--starve-critics needs --journey')
  })

  it('--spend-compare implies the journey and runs on its own', () => {
    const c = parse('--spend-compare', '--seeds', '3')
    expect(c.ok && c.options.mode === 'journey' && [c.options.spendCompare, c.options.seeds, c.options.chain]).toEqual([true, 3, true])
    expect(errorOf('--spend-compare', '--meta')).toContain('--spend-compare')
    expect(errorOf('--spend-compare', '--rule-compare')).toContain('--spend-compare')
    expect(errorOf('--spend-compare', '--no-chain')).toContain('--spend-compare')
  })
  it('--meta ranks up by default; --no-prestige turns it off; both flags need --meta', () => {
    const on = parse('--meta')
    expect(on.ok && on.options.mode === 'journey' && on.options.prestige).toBe(true)
    const named = parse('--meta', '--prestige')
    expect(named.ok && named.options.mode === 'journey' && named.options.prestige).toBe(true)
    const off = parse('--meta', '--no-prestige')
    expect(off.ok && off.options.mode === 'journey' && off.options.prestige).toBe(false)
    const plain = parse('--journey')
    expect(plain.ok && plain.options.mode === 'journey' && plain.options.prestige).toBe(false)
    expect(errorOf('--journey', '--prestige')).toContain('--prestige')
    expect(errorOf('--journey', '--no-prestige')).toContain('--meta')
  })
  it('--start-tier needs --meta, takes 1 to 8 and at most the top tier', () => {
    const ok = parse('--meta', '--start-tier', '3')
    expect(ok.ok && ok.options.mode === 'journey' && ok.options.startTier).toBe(3)
    const none = parse('--meta')
    expect(none.ok && none.options.mode === 'journey' && none.options.startTier).toBe(0)
    expect(errorOf('--journey', '--start-tier', '3')).toContain('--start-tier needs --meta')
    expect(errorOf('--meta', '--start-tier', '0')).toContain('--start-tier')
    expect(errorOf('--meta', '--start-tier', '9')).toContain('--start-tier')
    expect(errorOf('--meta', '--start-tier')).toContain('requires a value')
    expect(errorOf('--meta', '--start-tier', '4')).toContain('beyond the top prestige tier')
  })

  it('--fourth-branch is off unless given', () => {
    const off = parse('--meta')
    expect(off.ok && off.options.mode === 'journey' && off.options.fourthBranch).toBe(false)
    const on = parse('--meta', '--fourth-branch')
    expect(on.ok && on.options.mode === 'journey' && on.options.fourthBranch).toBe(true)
  })
  it('--meta implies the journey, --runs takes 2 to 5', () => {
    const r = parse('--meta', '--seeds', '3', '--runs', '3')
    expect(r.ok && r.options.mode === 'journey' && r.options.meta && r.options.runs).toBe(3)
    expect(r.ok && r.options.mode === 'journey' && r.options.starterKit).toBe(true)
    const off = parse('--meta', '--no-starterkit')
    expect(off.ok && off.options.mode === 'journey' && off.options.starterKit).toBe(false)
    const only = parse('--meta', '--starterkit-only')
    expect(only.ok && only.options.mode === 'journey' && only.options.kitOnly).toBe(true)
    expect(errorOf('--meta', '--runs', '1')).toContain('--runs')
    expect(errorOf('--meta', '--runs', '6')).toContain('--runs')
    const five = parse('--meta', '--runs', '5')
    expect(five.ok && five.options.mode === 'journey' && five.options.runs).toBe(5)
    expect(errorOf('--meta', '--no-chain')).toContain('--meta')
  })

  it('rejects bad journey values', () => {
    expect(errorOf('--journey', '--seeds', '0')).toContain('--seeds')
    expect(errorOf('--journey', '--seeds', '201')).toContain('--seeds')
    expect(errorOf('--journey', '--max-days', 'x')).toContain('--max-days')
    expect(errorOf('--journey', '--fryer', 'two')).toContain('--fryer')
    expect(errorOf('--journey', '--seeds', '2', '--example', '3')).toContain('beyond')
    expect(errorOf('--journey', '--seeds')).toContain('requires a value')
  })

  it('--no-pause turns the pantry pause off in both modes', () => {
    const run = parse('--layout', 'friesLine', '--seed', 'a', '--days', '1', '--no-pause')
    expect(run.ok && run.options.mode === 'run' && run.options.pause).toBe(false)
    const j = parse('--journey', '--no-pause')
    expect(j.ok && j.options.mode === 'journey' && j.options.pause).toBe(false)
  })

  it('--no-upgrades and --no-pass2 turn the restaurant growth purchases off (journey only)', () => {
    const j = parse('--journey', '--no-upgrades', '--no-pass2')
    expect(j.ok && j.options.mode === 'journey' && [j.options.upgrades, j.options.pass2]).toEqual([false, false])
    const one = parse('--journey', '--no-pass2')
    expect(one.ok && one.options.mode === 'journey' && [one.options.upgrades, one.options.pass2]).toEqual([true, false])
  })

  it('--no-chain stops at the restaurant end screen and keeps the old 40 day default; --max-days overrides', () => {
    const j = parse('--journey', '--no-chain')
    expect(j.ok && j.options.mode === 'journey' && [j.options.chain, j.options.maxDays]).toEqual([false, 40])
    const m = parse('--journey', '--no-chain', '--max-days', '50')
    expect(m.ok && m.options.mode === 'journey' && [m.options.chain, m.options.maxDays]).toEqual([false, 50])
    const d = parse('--journey')
    expect(d.ok && d.options.mode === 'journey' && [d.options.chain, d.options.maxDays]).toEqual([true, 60])
  })

  it('pasta is off by default; --pasta turns it on, --no-pasta off again, and it cannot be combined with pizza', () => {
    expect(parse('--journey')).toMatchObject({ options: { pasta: false } })
    expect(parse('--journey', '--pasta')).toMatchObject({ options: { pasta: true } })
    expect(parse('--journey', '--pasta', '--no-pasta')).toMatchObject({ options: { pasta: false } })
    expect(parse('--journey', '--pasta', '--pizza')).toMatchObject({ ok: false })
  })

  it('sushi is off by default; --sushi turns it on, --no-sushi off again, and it cannot be combined with pizza or pasta', () => {
    expect(parse('--journey')).toMatchObject({ options: { sushi: false } })
    expect(parse('--journey', '--sushi')).toMatchObject({ options: { sushi: true } })
    expect(parse('--journey', '--sushi', '--no-sushi')).toMatchObject({ options: { sushi: false } })
    expect(parse('--journey', '--sushi', '--pizza')).toMatchObject({ ok: false })
    expect(parse('--journey', '--sushi', '--pasta')).toMatchObject({ ok: false })
  })

  it('pizza is off by default; --pizza turns it on and --no-pizza off again', () => {
    expect(parse('--journey')).toMatchObject({ options: { pizza: false } })
    expect(parse('--journey', '--pizza')).toMatchObject({ options: { pizza: true } })
    expect(parse('--journey', '--pizza', '--no-pizza')).toMatchObject({ options: { pizza: false } })
    expect(parse('--meta', '--pizza')).toMatchObject({ options: { pizza: true } })
  })

  it('dessert is off by default; --dessert turns it on and --no-dessert off again', () => {
    expect(parse('--journey')).toMatchObject({ options: { dessert: false } })
    expect(parse('--journey', '--dessert')).toMatchObject({ options: { dessert: true } })
    expect(parse('--journey', '--dessert', '--no-dessert')).toMatchObject({ options: { dessert: false } })
    expect(parse('--meta', '--dessert')).toMatchObject({ options: { dessert: true } })
  })

  it('--pizza-for-soup implies --pizza and --no-pizza clears both', () => {
    expect(parse('--journey', '--pizza')).toMatchObject({ options: { pizza: true, pizzaForSoup: false } })
    expect(parse('--journey', '--pizza-for-soup')).toMatchObject({ options: { pizza: true, pizzaForSoup: true } })
    expect(parse('--journey', '--pizza-for-soup', '--no-pizza')).toMatchObject({ options: { pizza: false, pizzaForSoup: false } })
  })

  it('catering is off by default; --catering turns it on and --no-catering off again', () => {
    expect(parse('--journey')).toMatchObject({ options: { catering: false } })
    expect(parse('--journey', '--catering')).toMatchObject({ options: { catering: true } })
    expect(parse('--journey', '--catering', '--no-catering')).toMatchObject({ options: { catering: false } })
    expect(parse('--meta', '--catering')).toMatchObject({ options: { catering: true } })
  })

  it('the lemonade line is on by default; --no-drinks turns it off', () => {
    expect(parse('--journey')).toMatchObject({ options: { drinks: true } })
    expect(parse('--journey', '--no-drinks')).toMatchObject({ options: { drinks: false } })
    expect(parse('--journey', '--drinks')).toMatchObject({ options: { drinks: true } })
    expect(parse('--journey', '--no-drinks', '--drinks')).toMatchObject({ options: { drinks: true } })
  })

  it('--no-trend and --no-seasonal turn those player habits off (on by default)', () => {
    const parse = (flags: string[]) => parseArgs(['--journey', ...flags], DEFS, ['friesLine'])
    expect(parse([])).toMatchObject({ options: { trend: true, seasonal: true } })
    expect(parse(['--no-trend', '--no-seasonal'])).toMatchObject({ options: { trend: false, seasonal: false } })
  })

  it('--no-pro turns the pro fryer purchase off (journey only)', () => {
    const j = parse('--journey', '--no-pro')
    expect(j.ok && j.options.mode === 'journey' && j.options.pro).toBe(false)
    const d = parse('--journey')
    expect(d.ok && d.options.mode === 'journey' && d.options.pro).toBe(true)
  })
})
