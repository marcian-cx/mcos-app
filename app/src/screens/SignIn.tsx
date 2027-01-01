import '../styles/tasks.css'
import { signIn } from '../lib/github.ts'
import { Sunrise } from '../ui/Enso.tsx'
import { HowLink } from '../ui/How.tsx'

// First launch only: sign in with GitHub, as the old mcos did.
export function SignIn({ failed }: { failed: boolean }) {
  return (
    <main className="signin-page">
      <Sunrise whole={!failed} />
      <div className="words">
        <h1>mcos</h1>
        <p className="entry">your tasks and habits live in the mcos repo. sign in with github to reach them.</p>
        {failed && (
          <p className="failed" role="alert">
            sign-in didn't finish. try again.
          </p>
        )}
        <div className="does">
          <button className="pb" onClick={signIn}>
            sign in with github
          </button>
          <HowLink />
        </div>
      </div>
    </main>
  )
}
