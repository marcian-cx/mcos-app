import { undoToast, useToast } from '../lib/actions.ts'

// "sent to next · undo", for five seconds, just above the nav.
export function Toast() {
  const t = useToast()
  return (
    <div className="toast" role="status" aria-live="polite">
      {t && (
        <>
          <span key={t.key} className={t.message.startsWith('done') ? 'm did' : 'm'}>{t.message}</span>
          <button className="tap" onClick={undoToast}>
            <span className="box">undo</span>
          </button>
        </>
      )}
    </div>
  )
}
