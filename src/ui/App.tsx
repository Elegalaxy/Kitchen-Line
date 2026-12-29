import { useEffect, useState, useSyncExternalStore } from 'react'
import { canFranchise } from '../sim/franchise.ts'
import { prestigeOf } from '../sim/prestige.ts'
import { handleHotkey, report, togglePantriesAction } from './actions.ts'
import type { Ctx } from './actions.ts'
import BuildControls from './BuildControls.tsx'
import { gridHint, isDragTool } from './buildControls.ts'
import GridCanvas from './canvas/GridCanvas.tsx'
import DaySummary from './DaySummary.tsx'
import { debugLog } from './debug.ts'
import EndScreen from './EndScreen.tsx'
import { focusKitchenAfterPaint } from './focusKitchen.ts'
import FranchiseModal from './FranchiseModal.tsx'
import GoalTracker from './GoalTracker.tsx'
import { interpretKey } from './hotkeys.ts'
import { startLoop } from './loop.ts'
import { attachSound } from './sound/controller.ts'
import OrdersStrip from './OrdersStrip.tsx'
import SidePanel from './SidePanel.tsx'
import { getBrowserStorage } from './persistence.ts'
import IntroNote from './IntroNote.tsx'
import { introNote, readSeenIntros, writeSeenIntros } from './introNotes.ts'
import MetaNotice from './MetaNotice.tsx'
import SaveNotice from './SaveNotice.tsx'
import ServiceWarning from './ServiceWarning.tsx'
import { serviceIssues } from './serviceReadiness.ts'
import type { ServiceIssue } from './serviceReadiness.ts'
import { getGameSession } from './session.ts'
import { clearTutorialDone, clearTutorialHelp, guideHiddenForRun, newGameRearmsGuide, readTutorialDone } from './tutorialLatch.ts'
import { useSnapshot } from './store.ts'
import Toast from './Toast.tsx'
import TileInfo from './TileInfo.tsx'
import TopBar from './TopBar.tsx'
import TutorialCard from './TutorialCard.tsx'
import WelcomeBack from './WelcomeBack.tsx'
import { formatMoney } from './format.ts'
import type { KitChoices } from './franchiseView.ts'
import { createUiStore, useUi } from './uiState.ts'
import { isPro } from '../sim/stations.ts'
import { variantName } from './palette.ts'

function isTextField(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)
}

function isGrid(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.classList.contains('grid-canvas')
}

export default function App() {
  const session = getGameSession()
  const store = session.store
  const [notice, setNotice] = useState(session.notice)
  const [uiStore] = useState(() => {
    const ui = createUiStore()
    if (guideHiddenForRun(session.meta.runsCompleted) || readTutorialDone(getBrowserStorage())) ui.set({ guideDone: true })
    return ui
  })
  const [franchiseOpen, setFranchiseOpen] = useState(false)
  const [metaNotice, setMetaNotice] = useState(session.metaNotice)
  const [seenIntros, setSeenIntros] = useState(() => readSeenIntros(getBrowserStorage()))
  const newGame = (): void => {
    session.newGame()
    const rearm = newGameRearmsGuide(session.meta.runsCompleted)
    if (rearm) {
      clearTutorialDone(getBrowserStorage())
      clearTutorialHelp(getBrowserStorage())
    }
    uiStore.set({ hintsHidden: false, selectedId: null, tool: null, clip: null, fast: false, guideDone: !rearm, tab: 'build' })
    setNotice(null)
  }
  const franchiseOut = (picks: string[], kit: KitChoices): { ok: true } | { ok: false; reason: string } => {
    const out = session.franchiseOut(picks, kit)
    if (out.ok) {
      uiStore.set({ hintsHidden: false, selectedId: null, tool: null, clip: null, fast: false, guideDone: true, tab: 'build' })
      setNotice(null)
      setFranchiseOpen(false)
    }
    return out
  }
  const snap = useSnapshot(store)
  const ui = useUi(uiStore)
  const picked = ui.selectedId === null ? undefined : snap.state.buildings[ui.selectedId]
  const selectedName =
    picked === undefined ? null : isPro(picked) ? variantName(store.defs, picked.kind) : store.defs.buildings[picked.kind].name
  const ctx: Ctx = { store, ui: uiStore }
  const awayReport = useSyncExternalStore(session.onAway, () => session.awayReport)
  // A tab that comes back with another dialog open gets a toast instead of a second dialog.
  useEffect(
    () =>
      session.onAway(() => {
        const report = session.awayReport
        if (report === null) return
        if (document.querySelector('[aria-modal="true"], dialog[open]') !== null) {
          uiStore.showToast(`Welcome back: +${formatMoney(report.total)} earned while away`, 'info')
          session.clearAway()
        } else if (store.getState().phase === 'service') store.setSpeed(0)
      }),
    [session, store, uiStore],
  )
  const [serviceWarning, setServiceWarning] = useState<ServiceIssue[]>([])
  const openService = (): void => {
    const phaseBefore = store.getState().phase
    setServiceWarning([])
    const result = store.dispatch({ type: 'openService' })
    report(ctx, result)
    const phaseAfter = store.getState().phase
    debugLog('[ui]', 'open service', { ok: result.ok, phaseBefore, phaseAfter })
    if (phaseBefore === 'build' && phaseAfter === 'service') focusKitchenAfterPaint('service')
  }
  const requestOpenService = (): void => {
    const state = store.getState()
    if (state.phase !== 'build') return
    const issues = serviceIssues(state, store.defs)
    debugLog('[ui]', 'pre-service route check', issues.map(({ dish }) => dish))
    if (issues.length === 0) openService()
    else {
      debugLog('[ui]', 'service warning shown', issues.map(({ dish }) => dish))
      setServiceWarning(issues)
    }
  }
  const cancelServiceWarning = (): void => {
    debugLog('[ui]', 'service warning canceled')
    setServiceWarning([])
  }
  const dismissSummary = (): void => {
    const phaseBefore = store.getState().phase
    const result = store.dispatch({ type: 'dismissSummary' })
    const phaseAfter = store.getState().phase
    debugLog('[ui]', 'dismiss summary', { ok: result.ok, phaseBefore, phaseAfter })
    if (phaseBefore === 'summary' && phaseAfter === 'build') focusKitchenAfterPaint('build')
  }

  useEffect(() => {
    debugLog('[ui]', 'app mounted')
    const stop = startLoop(store)
    const stopSound = attachSound(store)
    const actions: Ctx = { store, ui: uiStore }
    // Keep Space's native activation on focused controls. The grid and page
    // background have no activation of their own, so Space can pause there.
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || isTextField(e.target)) return
      // Summary, end screen and the service warning keep keys inside the dialog.
      if (document.querySelector('[aria-modal="true"], dialog[open]') !== null) return
      if (e.code === 'Space') {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        if (e.target !== document.body && e.target !== document.documentElement && !isGrid(e.target)) return
        e.preventDefault()
        if (!e.repeat) store.togglePause()
        return
      }
      const action = interpretKey(e)
      if (action === null) return
      if (e.repeat && action.type !== 'move') return
      if (handleHotkey(actions, action, isGrid(e.target))) e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      stop()
      stopSound()
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [store, uiStore])

  const hint = gridHint(store.defs, ui, snap.state)
  const intro = introNote(snap.state, store.defs, seenIntros)
  const dismissIntro = (): void => {
    if (intro === null) return
    const next = [...seenIntros, intro.id]
    setSeenIntros(next)
    writeSeenIntros(getBrowserStorage(), next)
  }

  return (
    <main className="app">
      <TopBar ctx={ctx} store={store} snap={snap} run={session.meta.runsCompleted + 1} reachedTier={prestigeOf(session.meta)}
        onNewGame={newGame} onOpenService={requestOpenService} />
      {serviceWarning.length > 0 && (
        <ServiceWarning issues={serviceWarning} onCancel={cancelServiceWarning} onOpen={openService} />
      )}
      {metaNotice !== null && <MetaNotice reason={metaNotice} onDismiss={() => setMetaNotice(null)} />}
      {intro !== null && (
        <IntroNote
          note={intro}
          onDismiss={dismissIntro}
          onOpen={() => {
            uiStore.set({ tab: intro.tab })
            dismissIntro()
          }}
        />
      )}
      {awayReport !== null && <WelcomeBack report={awayReport} onDismiss={session.clearAway} />}
      {awayReport === null && snap.state.phase === 'summary' && (
        <DaySummary state={snap.state} defs={store.defs} onDismiss={dismissSummary}
          onTogglePantries={() => togglePantriesAction(ctx)}
          stationStats={store.stationStats}
        />
      )}
      {awayReport === null && snap.state.phase === 'won' && !franchiseOpen && (
        <EndScreen
          state={snap.state}
          defs={store.defs}
          meta={session.meta}
          onKeepPlaying={() => store.dispatch({ type: 'dismissSummary' })}
          onFranchise={() => setFranchiseOpen(true)}
        />
      )}
      {franchiseOpen && canFranchise(snap.state) && (
        <FranchiseModal
          state={snap.state}
          meta={session.meta}
          defs={store.defs}
          onClose={() => setFranchiseOpen(false)}
          onFranchise={franchiseOut}
        />
      )}
      <div className="workspace">
        <div className="stage">
          <GoalTracker snap={snap} defs={store.defs} />
          <OrdersStrip state={snap.state} defs={store.defs} />
          <div className="play">
            <TutorialCard ctx={ctx} snap={snap} ui={ui} onOpenService={requestOpenService} />
            <div className="play-main">
              <GridCanvas store={store} ui={uiStore} />
              <div className="build-controls-slot">
                <BuildControls ctx={ctx} ui={ui} selected={selectedName} />
              </div>
              <TileInfo state={snap.state} defs={store.defs} ui={ui} />
              <p className="hint">
                {hint.lead}
                {hint.keys !== '' && <span className="hint-keys">{hint.keys}</span>}
                {hint.touch !== '' && <span className="hint-touch">{hint.touch}</span>}
                {isDragTool(ui.tool) && <span className="touch-hint"> Touch: drag with two fingers to pan.</span>}
              </p>
            </div>
          </div>
        </div>
        <SidePanel ctx={ctx} snap={snap} ui={ui} onFranchise={() => setFranchiseOpen(true)} />
      </div>
      {notice !== null && <SaveNotice reason={notice} onStartNew={newGame} />}
      <Toast toast={ui.toast} />
    </main>
  )
}
