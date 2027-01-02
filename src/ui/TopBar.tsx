// Top bar: day, money, reputation (4.2★ with a change arrow since the day started), clock, phase badge, day bar, the "Open for service" button (build
// phase only) and the speed segmented control (pause / 1x / 2x / 4x). The closing and critic cues share a
// live region: a reserved row on wide screens; on phones they are pinned to the bottom of the screen
// above a reserved band so the page never scrolls under them, and shrink to a short form after a
// few seconds; a tap on the text switches between the two (the full text is always read out). On narrow
// desktop windows the season, trend and pause texts shorten (CSS `.compact-hide`, still read out);
// narrower still (and on phones) self-explanatory labels and "for service" go too (`.tight-hide`).
// The three `.topbar-group`s are the phone rows; wider screens flow their items as one bar.

import { useCallback, useState } from 'react'
import { DAY_PHASE_STARTS, DAY_TICKS } from '../sim/constants.ts'
import { reputationOf } from '../sim/customers.ts'
import { togglePantriesAction } from './actions.ts'
import type { Ctx } from './actions.ts'
import { closingSoonView } from './closingSoon.ts'
import { clockText, PHASE_TEXT, phaseKey, reputationView } from './format.ts'
import Money from './Money.tsx'
import SettingsMenu from './SettingsMenu.tsx'
import { SPEEDS } from './store.ts'
import type { GameStore, Snapshot, Speed } from './store.ts'
import { prestigeBadge } from './franchiseView.ts'
import { criticCueKey, criticNotice, criticShortText } from './criticView.ts'
import { runRuleLines } from './ruleView.ts'
import { seasonDetails, seasonView } from './seasonView.ts'
import StatDisclosure from './StatDisclosure.tsx'
import { trendDetails, trendView } from './trendView.ts'
import { useShrunk } from './useShrunk.ts'

const SPEED_LABEL: Record<Speed, string> = { 0: 'Pause', 1: '1×', 2: '2×', 4: '4×' }

/** Rush bands for the day bar, as percentages of the day. Stripes and a label mark them. */
const RUSH_BANDS = DAY_PHASE_STARTS.flatMap((p, i) => {
  if (p.phase !== 'open' && p.phase !== 'closing' && p.phase !== 'quiet') {
    const end = DAY_PHASE_STARTS[i + 1]?.from ?? DAY_TICKS
    return [{ label: p.phase === 'lunchRush' ? 'Lunch' : 'Dinner', left: (p.from / DAY_TICKS) * 100, width: ((end - p.from) / DAY_TICKS) * 100 }]
  }
  return []
})

export default function TopBar({ ctx, store, snap, run, reachedTier = 0, onNewGame, onOpenService }: {
  ctx: Ctx; store: GameStore; snap: Snapshot; run: number; reachedTier?: number; onNewGame: () => void; onOpenService: () => void
}) {
  const s = snap.state
  const phase = PHASE_TEXT[phaseKey(s)]
  const pct = (Math.min(s.dayTick, DAY_TICKS) / DAY_TICKS) * 100
  const rep = reputationView(reputationOf(s), s.repAtDayStart)
  const closing = closingSoonView(s)
  const trend = trendView(s, ctx.store.defs)
  const season = seasonView(s, ctx.store.defs)
  const critic = criticNotice(s, ctx.store.defs)
  const rules = runRuleLines(s, ctx.store.defs)
  const prestige = prestigeBadge(s, ctx.store.defs, reachedTier)
  // Phones only (CSS): the cue sits in a reserved bottom band, and the critic notice can be closed and both cues shrink.
  const [hiddenCue, setHiddenCue] = useState<string | null>(null)
  const criticKey = critic === null ? null : criticCueKey(s.day, critic)
  const closingCue = useShrunk(closing.active ? `closing:${s.day}` : null)
  const criticSize = useShrunk(closing.active ? null : criticKey)
  const [closingHead, closingDetail] = closing.text.split(': ')
  // Stat details: one open at a time.
  const [openStat, setOpenStat] = useState<string | null>(null)
  const closeStat = useCallback(() => setOpenStat(null), [])
  const disclosure = (id: string) => ({
    id,
    open: openStat === id,
    onToggle: () => setOpenStat((cur) => (cur === id ? null : id)),
    onClose: closeStat,
  })
  const repLabel = `Reputation ${rep.text} stars${rep.dir === null ? '' : rep.dir === 'up' ? ', up since day start' : ', down since day start'}`
  return (
    <header className="topbar">
      <div className="topbar-group topbar-main">
        {run >= 2 &&
          (rules.length === 0 ? (
            <dl className="stat stat-run" title={`Franchise run ${run}`}>
              <dt>Run</dt>
              <dd className="num">{run}</dd>
            </dl>
          ) : (
            // The same stat, pressable: it lists the house rules of this run (no extra width).
            <StatDisclosure {...disclosure('run')} label="Run" lines={[`House rules of franchise run ${run}`, ...rules]} className="stat-run">
              {run}
              <span className="sr-only">: house rules</span>
            </StatDisclosure>
          ))}
        {prestige !== null && (
          // Read-only: a plain label with a tooltip, not a control.
          <span className="prestige-badge" title={prestige.tooltip} role="img" aria-label={prestige.tooltip}>
            {prestige.text}
            {prestige.note !== null && <span className="prestige-note"> {prestige.note}</span>}
          </span>
        )}
        <dl className="stat">
          <dt>Day</dt>
          <dd className="num">{s.day}</dd>
        </dl>
        <dl className="stat">
          <dt className="tight-hide">Money</dt>
          <dd className="num money">
            <Money cents={s.money} />
          </dd>
        </dl>
        <StatDisclosure
          {...disclosure('rating')}
          label="Rating"
          lines={[repLabel]}
          className="stat-rating"
          labelClass="tight-hide"
          valueClass="rep"
        >
          <span aria-hidden="true">{rep.text}★</span>
          <span className="sr-only">{repLabel}</span>
          <span className={`rep-delta${rep.dir === null ? '' : ` ${rep.dir}`}`} aria-hidden="true">
            {rep.dir === 'up' ? '▲' : rep.dir === 'down' ? '▼' : ''}
          </span>
        </StatDisclosure>
        <dl className="stat">
          <dt className="tight-hide">Time</dt>
          <dd className="num clock">{clockText(s.dayTick)}</dd>
        </dl>
      </div>
      <div className="topbar-group topbar-today">
        {season !== null && (
          <StatDisclosure {...disclosure('season')} label="Season" lines={seasonDetails(season)} className="stat-season">
            <span aria-hidden="true">{season.emoji}</span> <span className="compact-hide">{season.name}</span> {season.count}
            <span className="sr-only">: {season.progress}</span>
          </StatDisclosure>
        )}
        {trend !== null && (
          <StatDisclosure {...disclosure('trend')} label="Trend" lines={trendDetails(trend)} className="stat-trend">
            <span aria-hidden="true">🔥</span> {trend.name} <span className="compact-hide">{trend.factor}</span>
            <span className="sr-only">: {trend.text}</span>
          </StatDisclosure>
        )}
        <span className="phase-badge" role="status" aria-label={`Phase: ${phase.word}`}>
          <span aria-hidden="true">{phase.icon}</span> {phase.word}
        </span>
      </div>
      <div className="topbar-group topbar-actions">
        {s.phase === 'build' && (
          <button type="button" className="btn-primary open-btn" onClick={onOpenService}>
            <span aria-hidden="true">▶</span> Open<span className="tight-hide"> for service</span>
          </button>
        )}
        <div className="topbar-controls">
          <div className="segmented" role="group" aria-label="Game speed">
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                className="seg-btn"
                aria-pressed={snap.speed === sp}
                onClick={() => store.setSpeed(sp)}
              >
                <span aria-hidden="true">{sp === 0 ? '⏸' : ''}</span>
                <span className={sp === 0 ? 'compact-hide' : undefined}>{SPEED_LABEL[sp]}</span>
              </button>
            ))}
          </div>
          <SettingsMenu run={run} onNewGame={onNewGame} />
        </div>
      </div>
      <div className="closing-slot" role="status" aria-live="polite">
        {closing.active && (
          <div className={`closing-cue${closingCue.shrunk ? ' cue-compact' : ''}`}>
            <span className="closing-text">
              <span aria-hidden="true">⚠</span> {closingHead}
              <span className="cue-detail">: {closingDetail}</span> <span className="num">({closing.secondsLeft} s)</span>
              {/* Phones only (CSS): covers the text. */}
              <button type="button" className="cue-expand" aria-label="Full notice" aria-expanded={!closingCue.shrunk} onClick={closingCue.toggle} />
            </span>
            {closing.showPauseButton && (
              <button type="button" className="btn-closing" onClick={() => togglePantriesAction(ctx)}>
                <span aria-hidden="true">⏸</span> Pause pantries
              </button>
            )}
            {closing.pausedNote !== null && (
              <span className="closing-note">
                <span aria-hidden="true">✓</span> {closing.pausedNote}
              </span>
            )}
          </div>
        )}
        {!closing.active && critic !== null && (
          <div className={`critic-cue critic-${critic.kind}${criticSize.shrunk ? ' cue-compact' : ''}${hiddenCue === criticKey ? ' cue-hidden' : ''}`}>
            <span className="critic-badge">
              <span aria-hidden="true">★</span> CRITIC
            </span>
            <span className="critic-text cue-detail">{critic.text}</span>
            {/* Phones only (CSS), once shrunk. */}
            <span className="cue-short" aria-hidden="true">
              {criticShortText(critic)}
            </span>
            {/* Phones only (CSS): covers the badge and text. */}
            <button type="button" className="cue-expand" aria-label="Full notice" aria-expanded={!criticSize.shrunk} onClick={criticSize.toggle} />
            <button
              type="button"
              className="btn-quiet cue-dismiss"
              aria-label="Hide critic notice"
              onClick={(e) => {
                // The button disappears with the cue: keep keyboard focus in the top bar.
                const bar = e.currentTarget.closest('.topbar')
                setHiddenCue(criticKey)
                bar?.querySelector<HTMLButtonElement>('.seg-btn[aria-pressed="true"]')?.focus({ preventScroll: true })
              }}
            >
              <span aria-hidden="true">✕</span>
            </button>
          </div>
        )}
      </div>
      <div
        className="daybar"
        role="progressbar"
        aria-label="Day progress"
        aria-valuemin={0}
        aria-valuemax={DAY_TICKS}
        aria-valuenow={Math.min(s.dayTick, DAY_TICKS)}
        aria-valuetext={`${clockText(s.dayTick)}, ${phase.word}`}
      >
        {RUSH_BANDS.map((b) => (
          <span key={b.label} className="daybar-band" style={{ left: `${b.left}%`, width: `${b.width}%` }}>
            {b.label}
          </span>
        ))}
        <span className="daybar-fill" style={{ width: `${pct}%` }} />
      </div>
    </header>
  )
}
