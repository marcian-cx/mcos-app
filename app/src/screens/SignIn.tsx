import { signIn } from '../lib/github.ts'
import { HowLink } from '../ui/How.tsx'
import { Logo } from '../ui/Enso.tsx'

// First launch only: sign in with GitHub, as the old mcos did.
export function SignIn({ failed }: { failed: boolean }) {
  return (
    <div className="scroll">
      <div className="head">
        <div className="top">
          <h1 className="m">
            <Logo />
            mcos
          </h1>
          <HowLink />
        </div>
      </div>
      <div className="signin">
        <p>Your tasks and habits live in the mcos repo. Sign in with GitHub to reach them.</p>
        {failed && <p className="m">Sign-in didn't finish. Try again.</p>}
        <button className="pb" onClick={signIn}>
          sign in with github
        </button>
      </div>
    </div>
  )
}
