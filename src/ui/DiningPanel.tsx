// Dining room section of the Upgrades tab (GAME_DESIGN 6.7): KPIs, the waiter stepper, a Table / Plant / Remove
// choice and the room as a grid of buttons. Restaurant tier only; read-only outside the build phase.

import { useState } from 'react'
import { report } from './actions.ts'
import type { Ctx } from './actions.ts'
import { debugLog } from './debug.ts'
import { diningPanelView } from './diningView.ts'
import type { DiningTile } from './diningView.ts'
import { formatMoney } from './format.ts'
import type { Snapshot } from './store.ts'

type Tool = 'table' | 'plant' | 'remove'

export default function DiningPanel({ ctx, snap }: { ctx: Ctx; snap: Snapshot }) {
  const { store } = ctx
  const { defs } = store
  const [tool, setTool] = useState<Tool>('table')
  const view = diningPanelView(snap.state, defs)
  if (view === null || defs.dining === undefined) return null
  const { pieces } = defs.dining
  const locked = view.readOnly !== null

  const press = (tile: DiningTile): void => {
    debugLog('[ui]', 'dining tile', tool, tile.x, tile.y)
    report(
      ctx,
      store.dispatch(
        tool === 'remove' ? { type: 'removeDining', x: tile.x, y: tile.y } : { type: 'placeDining', piece: tool, x: tile.x, y: tile.y },
      ),
    )
  }
  const hire = (count: number): void => {
    debugLog('[ui]', 'set waiters', count)
    report(ctx, store.dispatch({ type: 'setWaiters', count }))
  }
  const tools: { id: Tool; text: string; cost: string | null }[] = [
    { id: 'table', text: `${pieces.table.emoji} ${pieces.table.name}`, cost: formatMoney(pieces.table.cost) },
    { id: 'plant', text: `${pieces.plant.emoji} ${pieces.plant.name}`, cost: formatMoney(pieces.plant.cost) },
    { id: 'remove', text: '✖ Remove', cost: null },
  ]

  return (
    <section className="panel" aria-label="Dining room">
      <h2 className="panel-title">Dining room</h2>
      <p className="menu-note">
        Happy customers tip when tables are served. A plant next to a table makes it cosy. Every 2 served tables add a waiting place.
      </p>
      <dl className="dining-kpis">
        <div>
          <dt>Tables served</dt>
          <dd className="num">{view.tables}</dd>
        </div>
        <div>
          <dt>Tip</dt>
          <dd className="num">{view.tip}</dd>
        </div>
        <div>
          <dt>Wages</dt>
          <dd className="num">{view.wages}</dd>
        </div>
        <div>
          <dt>Tips last day</dt>
          <dd className="num">{view.tipsLastDay}</dd>
        </div>
      </dl>
      <div className="dining-waiters" role="group" aria-label="Waiters">
        <span>Waiters</span>
        <button type="button" className="btn dining-step" aria-label="Fewer waiters" disabled={locked || view.waiters <= 0} onClick={() => hire(view.waiters - 1)}>
          −
        </button>
        <output className="num" aria-live="polite">
          {view.waiters} / {view.waiterMax}
        </output>
        <button type="button" className="btn dining-step" aria-label="More waiters" disabled={locked || view.waiters >= view.waiterMax} onClick={() => hire(view.waiters + 1)}>
          +
        </button>
      </div>
      <fieldset className="dining-tools" disabled={locked}>
        <legend className="sr-only">What a tile press does</legend>
        {tools.map((t) => (
          <label key={t.id} className="dining-tool">
            <input type="radio" name="dining-tool" checked={tool === t.id} onChange={() => setTool(t.id)} />
            <span>
              {t.text}
              {t.cost !== null && <span className="num muted"> {t.cost}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <div className="dining-grid" style={{ gridTemplateColumns: `repeat(${view.width}, minmax(44px, 1fr))` }}>
        {view.tiles.map((tile) => {
          const content = (
            <>
              <span aria-hidden="true">{tile.icon}</span>
              <span className="dining-tile-text">{tile.text}</span>
            </>
          )
          return tile.kind === 'door' ? (
            <div key={`${tile.x},${tile.y}`} className="dining-door" title={tile.label}>
              {content}
            </div>
          ) : (
            <button
              key={`${tile.x},${tile.y}`}
              type="button"
              className={`dining-tile tone-${tile.tone}`}
              aria-label={tile.label}
              title={tile.label}
              disabled={locked}
              onClick={() => press(tile)}
            >
              {content}
            </button>
          )
        })}
      </div>
      {locked && <p className="goal-reason">⚠ {view.readOnly}</p>}
    </section>
  )
}
