// Inspector (right panel): details of the selected building as key-value rows (kind,
// facing, status as icon plus word, held items, progress) plus config controls that send
// `configure` commands, and Rotate / Sell buttons. Reads the throttled snapshot, so the
// numbers refresh about 5 times a second.

import type { ReactNode } from 'react'
import { ASSEMBLER_TICKS, PANTRY_INTERVALS } from '../sim/constants.ts'
import { refundOf, removeBlocked } from '../sim/commands.ts'
import { itemCost } from '../sim/season.ts'
import { isPro, stationTicks } from '../sim/stations.ts'
import type { Building, BuildingKind, ConfigFields, Defs, Item } from '../sim/types.ts'
import { removeAt, report, rotateAction } from './actions.ts'
import type { Ctx } from './actions.ts'
import { DIR_ARROW, dirName, formatMoney, reasonText, STATUS_TEXT } from './format.ts'
import { blockReason } from './blockReason.ts'
import { BUILDING_INFO } from './buildingInfo.ts'
import type { PaletteHover } from './BuildPalette.tsx'
import { hasVariant, paletteKinds, speedText, variantName, variantOf } from './palette.ts'
import { shownStatus } from './shownStatus.ts'
import { isTracked, stationStatsRows } from './stationStats.ts'
import type { Snapshot } from './store.ts'

const FAST_WHAT = 'A faster belt: items move through it quicker. Same rules as the belt.'

function proWhat(name: string): string {
  return `A faster ${name.toLowerCase()}: it works through each item in two thirds of the time. Same rules as the ${name.toLowerCase()}.`
}

function hoverEntries(defs: Defs): { key: string; kind: BuildingKind; fast: boolean }[] {
  return paletteKinds(defs).flatMap((kind) => {
    const base = { key: kind, kind, fast: false }
    return hasVariant(defs, kind) ? [base, { ...base, key: `${kind}-fast`, fast: true }] : [base]
  })
}

function HoverCopy({ defs, kind, fast }: { defs: Defs; kind: BuildingKind; fast: boolean }) {
  const def = defs.buildings[kind]
  const info = BUILDING_INFO[kind]
  const variant = fast ? variantOf(def) : undefined
  const name = fast ? variantName(defs, kind) : def.name
  const cost = variant !== undefined ? variant.cost : def.cost
  const tier = variant !== undefined ? variant.requiresTier : def.requiresTier
  const speed = speedText(defs, kind, fast)
  const baseSpeed = fast ? speedText(defs, kind, false) : null
  return (
    <>
      <p className="info-name">
        <span aria-hidden="true">{fast && kind === 'belt' ? '⏩' : def.emoji}</span> {name}
      </p>
      <p className="info-what">{fast ? (kind === 'belt' ? FAST_WHAT : proWhat(def.name)) : info.what}</p>
      <dl className="kv">
        <Row k="Cost">
          <span className="num">{formatMoney(cost)}</span>
        </Row>
        <Row k="Tier">{tier === 'stall' ? 'Stall' : 'Restaurant'}</Row>
        {speed !== null && (
          <Row k="Speed">
            <span className="num">{speed}</span>
            {baseSpeed !== null && <span className="muted"> (base {baseSpeed.replace(' per item', '')})</span>}
          </Row>
        )}
        <Row k="Items">{info.inOut}</Row>
      </dl>
    </>
  )
}

const TICKS_PER_SECOND = 10

function heldItems(b: Building): Item[] {
  switch (b.kind) {
    case 'belt':
      return b.slots.filter((s): s is Item => s !== null)
    case 'splitter':
    case 'merger':
    case 'filter':
      return b.buf === null ? [] : [b.buf]
    case 'chopper':
    case 'blender':
    case 'oven':
    case 'freezer':
    case 'boiler':
    case 'fryer':
    case 'stove':
      return [...b.input, ...(b.output === null ? [] : [b.output])]
    case 'assembler':
      return [...Object.values(b.inputs).flat(), ...(b.output === null ? [] : [b.output])]
    case 'pass':
      return b.shelf
    default:
      return []
  }
}

function heldText(defs: Defs, items: Item[]): string {
  if (items.length === 0) return 'Empty'
  const counts = new Map<string, number>()
  for (const it of items) counts.set(it.type, (counts.get(it.type) ?? 0) + 1)
  return [...counts]
    .map(([type, n]) => `${defs.items[type]?.emoji ?? '?'} ${defs.items[type]?.name ?? type}${n > 1 ? ` ×${n}` : ''}`)
    .join(', ')
}

/** Progress 0..100, or null when it does not apply. Station and assembler progress count up from 0. */
function progressPct(defs: Defs, b: Building): number | null {
  if (b.kind === 'pantry') return Math.round((100 * (b.interval - b.cooldown)) / b.interval)
  if (b.kind === 'chopper' || b.kind === 'blender' || b.kind === 'oven' || b.kind === 'freezer' || b.kind === 'boiler' || b.kind === 'fryer' || b.kind === 'stove') {
    const first = b.input[0]
    const recipe =
      first === undefined ? undefined : defs.stationRecipes.find((r) => r.station === b.kind && r.input === first.type)
    return recipe === undefined ? null : Math.min(100, Math.round((100 * b.progress) / stationTicks(recipe.ticks, isPro(b))))
  }
  if (b.kind === 'assembler') return Math.min(100, Math.round((100 * b.progress) / stationTicks(ASSEMBLER_TICKS, isPro(b))))
  return null
}

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="kv-row">
      <dt>{k}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function Throughput({ rows }: { rows: ReturnType<typeof stationStatsRows> }) {
  return (
    <div className="throughput">
      <h3 className="throughput-title">{rows.title}</h3>
      <dl className="kv">
        {rows.rows.map((r) => (
          <Row key={r.label} k={r.label}>
            <span className="num">{r.value}</span>
          </Row>
        ))}
      </dl>
      <p className="throughput-note">{rows.note}</p>
    </div>
  )
}

export default function Inspector({
  ctx,
  snap,
  selectedId,
  hover,
}: {
  ctx: Ctx
  snap: Snapshot
  selectedId: number | null
  hover: PaletteHover | null
}) {
  const { defs } = ctx.store
  if (hover !== null) {
    return (
      <section className="panel" aria-label="Inspector">
        <h2 className="panel-title">Inspector</h2>
        <div className="info-card">
          {hoverEntries(defs).map((entry) => {
            const active = entry.kind === hover.kind && entry.fast === hover.fast
            return (
              <div
                key={entry.key}
                className={active ? 'info-variant' : 'info-variant is-sizer'}
                aria-hidden={active ? undefined : true}
              >
                <HoverCopy defs={defs} kind={entry.kind} fast={entry.fast} />
              </div>
            )
          })}
        </div>
      </section>
    )
  }
  const b = selectedId === null ? undefined : snap.state.buildings[selectedId]
  if (b === undefined) {
    return (
      <section className="panel" aria-label="Inspector">
        <h2 className="panel-title">Inspector</h2>
        <div className="empty-state">
          <p className="empty-title">Select a building</p>
          <p className="empty">
            Click a building on the grid, or move the tile cursor with the arrow keys and press Enter, to see its status,
            items and settings.
          </p>
        </div>
      </section>
    )
  }
  const def = defs.buildings[b.kind]
  const shown = shownStatus(snap.state.phase, b)
  const status = STATUS_TEXT[shown]
  // A pantry that is only "Ready" has no running timer to show.
  const pct = shown === 'ready' ? null : progressPct(defs, b)
  const speed = speedText(defs, b.kind, isPro(b))
  const baseSpeed = speedText(defs, b.kind, false)
  const why = blockReason(snap.state, defs, b)
  const configure = (fields: ConfigFields): void => {
    report(ctx, ctx.store.dispatch({ type: 'configure', x: b.x, y: b.y, ...fields }))
  }
  const rawItems = Object.values(defs.items).filter((i) => i.kind === 'raw')
  const recipes = Object.values(defs.dishes).filter((d) => d.inputs !== undefined && snap.state.unlocked.includes(d.id))
  const sellBlocked = removeBlocked(snap.state, b)
  return (
    <section className="panel" aria-label="Inspector" id="inspector" tabIndex={-1}>
      <h2 className="panel-title">Inspector</h2>
      <dl className="kv">
        <Row k="Building">
          <span aria-hidden="true">{def.emoji}</span> {def.name}
          {isPro(b) && <span className="pro-tag">PRO</span>}
        </Row>
        {speed !== null && (
          <Row k="Speed">
            <span className="num">{speed}</span>
            {isPro(b) && baseSpeed !== null && <span className="muted"> (base {baseSpeed.replace(' per item', '')})</span>}
          </Row>
        )}
        <Row k="Position">
          <span className="num">
            {b.x}, {b.y}
          </span>
        </Row>
        <Row k="Facing">
          <span aria-hidden="true">{DIR_ARROW[b.dir]}</span> {dirName(b.dir)}
        </Row>
        <Row k="Status">
          <span aria-hidden="true">{status.icon}</span> {status.word}
        </Row>
        {why !== null && (
          <div className="why" role="status">
            <span aria-hidden="true">💡</span> {why}
          </div>
        )}
        <Row k="Holding">{heldText(defs, heldItems(b))}</Row>
        {b.kind === 'pass' && (
          <Row k="Arrived">
            <span className="num">{b.delivered}</span>
          </Row>
        )}
        <Row k="Progress">{pct === null ? '—' : <span className="num">{pct}%</span>}</Row>
      </dl>

      {isTracked(b.kind) && <Throughput rows={stationStatsRows(b.kind, ctx.store.stationStats(b.id), snap.state.day)} />}

      {b.kind === 'pantry' && (
        <div className="controls">
          <button
            type="button"
            className="btn pause-btn"
            aria-pressed={b.paused === true}
            onClick={() => configure({ paused: b.paused !== true })}
          >
            <span className="btn-main">
              <span aria-hidden="true">{b.paused === true ? '▶' : '⏸'}</span>{' '}
              {b.paused === true ? 'Paused: click to resume' : `${shown === 'ready' ? 'Ready' : 'Running'}: click to pause`}
            </span>
            <span className="btn-sub">
              {b.paused === true ? 'Buys and emits nothing until resumed.' : 'Pausing stops buying and emitting.'}
            </span>
          </button>
          <label className="field">
            <span>Ingredient</span>
            <select value={b.ingredient} onChange={(e) => configure({ ingredient: e.target.value })}>
              {rawItems.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.emoji} {i.name} ({formatMoney(itemCost(snap.state, defs, i.id) ?? i.cost ?? 0)})
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Emit every</span>
            <select value={b.interval} onChange={(e) => configure({ interval: Number(e.target.value) })}>
              {PANTRY_INTERVALS.map((t) => (
                <option key={t} value={t}>
                  {t / TICKS_PER_SECOND} s
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {b.kind === 'filter' && (
        <div className="controls">
          <label className="field">
            <span>Filter item</span>
            <select
              value={b.filterItem ?? ''}
              onChange={(e) => configure({ filterItem: e.target.value === '' ? null : e.target.value })}
            >
              <option value="">None</option>
              {Object.values(defs.items).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.emoji} {i.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {b.kind === 'assembler' && (
        <div className="controls">
          <label className="field">
            <span>Recipe</span>
            <select
              value={b.recipe ?? ''}
              onChange={(e) => configure({ recipe: e.target.value === '' ? null : e.target.value })}
            >
              <option value="">None</option>
              {recipes.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.emoji} {d.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div className="actions">
        <button type="button" className="btn act-btn" onClick={() => rotateAction(ctx)}>
          <span className="btn-main">
            <span aria-hidden="true">🔄</span> Rotate <kbd>R</kbd>
          </span>
        </button>
        <button type="button" className="btn act-btn" disabled={sellBlocked !== null} onClick={() => removeAt(ctx, { x: b.x, y: b.y })}>
          <span className="btn-main">
            <span aria-hidden="true">💰</span> Sell <span className="num">+{formatMoney(refundOf(defs, b))}</span>
          </span>
          {sellBlocked !== null && <span className="pal-reason">⚠ {reasonText(sellBlocked)}</span>}
        </button>
      </div>
    </section>
  )
}
