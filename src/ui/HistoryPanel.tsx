// Goals tab: profit of the last days as a small SVG bar chart, three summary rows and a table
// of every kept day (the text alternative).

import type { DayRecord } from '../sim/types.ts'
import { formatMoney } from './format.ts'
import { CHART_HEIGHT, CHART_WIDTH, historyBars, historySummary } from './historyView.ts'

export default function HistoryPanel({ history }: { history: readonly DayRecord[] }) {
  const summary = historySummary(history)
  const { bars, zeroY } = historyBars(history)
  return (
    <section className="panel" aria-label="Day history">
      <h2 className="panel-title">Day history</h2>
      <div className="history-chart">
        {summary === null ? (
          <p className="empty">No finished days yet. The chart appears after your first service.</p>
        ) : (
          <svg
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            preserveAspectRatio="none"
            role="img"
            aria-label={`Profit per day, ${history.length} days. Latest ${formatMoney(summary.last.profit)}. The table below lists every day.`}
          >
            {bars.map((b) => (
              <rect key={b.day} className={b.loss ? 'history-loss' : 'history-gain'} x={b.x} y={b.y} width={b.width} height={b.height}>
                <title>{`Day ${b.day}: ${formatMoney(history.find((h) => h.day === b.day)?.profit ?? 0)}`}</title>
              </rect>
            ))}
            <line className="history-zero" x1={0} y1={zeroY} x2={CHART_WIDTH} y2={zeroY} />
          </svg>
        )}
      </div>
      {summary !== null && (
        <>
          <p className="history-key">Profit per day, oldest first. Above the line: profit. Below: loss.</p>
          <dl className="kv">
            <div className="kv-row">
              <dt>Day {summary.last.day}</dt>
              <dd className="num">
                {formatMoney(summary.last.profit)}
                {summary.change !== null && summary.change !== 0 && (
                  <span className="muted">
                    {' '}
                    {summary.change > 0 ? '▲ +' : '▼ '}
                    {formatMoney(summary.change)}
                  </span>
                )}
              </dd>
            </div>
            <div className="kv-row">
              <dt>Best (day {summary.best.day})</dt>
              <dd className="num">{formatMoney(summary.best.profit)}</dd>
            </div>
            <div className="kv-row">
              <dt>Average</dt>
              <dd className="num">{formatMoney(summary.average)}</dd>
            </div>
          </dl>
          <details className="history-more">
            <summary>All {history.length === 1 ? 'days (1)' : `${history.length} days`}</summary>
            <div className="history-scroll">
              <table className="history-table">
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    <th scope="col">Profit</th>
                    <th scope="col">Served</th>
                    <th scope="col">Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {[...history].reverse().map((h) => (
                    <tr key={h.day}>
                      <th scope="row">{h.day}</th>
                      <td>{formatMoney(h.profit)}</td>
                      <td>
                        {h.served} / {h.customers}
                      </td>
                      <td>{h.reputation.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  )
}
