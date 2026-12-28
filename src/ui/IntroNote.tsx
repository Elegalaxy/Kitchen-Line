// A dismissible card introducing a late-game system (introNotes.ts). It does not block the game.

import type { IntroNoteView } from './introNotes.ts'

export default function IntroNote({ note, onOpen, onDismiss }: {
  note: IntroNoteView
  onOpen: () => void
  onDismiss: () => void
}) {
  return (
    <section className="intro-note" aria-labelledby="intro-note-title">
      <div className="intro-note-body">
        <h2 id="intro-note-title" className="intro-note-title">
          {note.title}
        </h2>
        <dl className="intro-note-rows">
          {note.rows.map((row) => (
            <div key={row.label} className="intro-note-row">
              <dt>{row.label}</dt>
              <dd className="num">{row.text}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="intro-note-actions">
        <button type="button" className="btn-primary" onClick={onDismiss}>
          Got it
        </button>
        <button type="button" className="btn-quiet" onClick={onOpen}>
          {note.openLabel}
        </button>
      </div>
    </section>
  )
}
