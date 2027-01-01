// Sign-in and the repo named in config.ts. The data lives in its data/ folder.

import { CLIENT_ID, OWNER, REPO } from '../config.ts'
import { FILES, type FileName, type Files } from './model.ts'

const BRANCH = 'main'
const DIR = 'data/'
const API = `https://api.github.com/repos/${OWNER}/${REPO}`

const KEY = 'mcos.auth'

interface Auth {
  token: string
  refresh?: string
  expires?: number // ms since epoch
}

export class AuthError extends Error {}
export class ConflictError extends Error {}

export function signedIn(): boolean {
  return localStorage.getItem(KEY) !== null
}

export function signIn() {
  // No redirect_uri: GitHub sends us back to the app's registered callback URL.
  location.href = `https://github.com/login/oauth/authorize?client_id=${CLIENT_ID}`
}

export function signOut() {
  localStorage.removeItem(KEY)
}

export function leave() {
  signOut()
  location.reload()
}

function save(data: { access_token?: string; refresh_token?: string; expires_in?: number }) {
  if (!data.access_token) throw new AuthError('no token')
  const auth: Auth = { token: data.access_token }
  if (data.refresh_token) auth.refresh = data.refresh_token
  if (data.expires_in) auth.expires = Date.now() + data.expires_in * 1000
  localStorage.setItem(KEY, JSON.stringify(auth))
}

async function exchange(body: object) {
  const res = await fetch('/api/auth/callback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: CLIENT_ID, ...body }),
  })
  if (!res.ok) throw new AuthError(`sign-in failed: ${res.status}`)
  save(await res.json())
}

// Called once on load: finishes a sign-in if GitHub sent us back with a code.
export async function finishSignIn(): Promise<void> {
  const code = new URLSearchParams(location.search).get('code')
  if (!code) return
  history.replaceState(null, '', '/')
  await exchange({ code })
}

async function token(): Promise<string> {
  const raw = localStorage.getItem(KEY)
  if (!raw) throw new AuthError('signed out')
  const auth = JSON.parse(raw) as Auth
  if (auth.expires && auth.refresh && Date.now() > auth.expires - 60_000) {
    await exchange({ refresh_token: auth.refresh })
    return token()
  }
  return auth.token
}

async function gh(path: string, init: RequestInit = {}, retried = false): Promise<Response> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${await token()}`,
      Accept: 'application/vnd.github+json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  })
  if (res.status === 401) {
    const auth = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Auth
    if (!retried && auth.refresh) {
      await exchange({ refresh_token: auth.refresh })
      return gh(path, init, true)
    }
    throw new AuthError('signed out')
  }
  return res
}

async function ok(res: Response): Promise<any> {
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${await res.text()}`)
  return res.json()
}

/** One call to somebody else's API, through api/call.ts, since most of them turn a browser away. */
export async function call(c: { url: string; method?: string; headers?: Record<string, string>; body?: string }): Promise<unknown> {
  // GitHub answers a browser itself, and knows who is signed in
  const own = c.url.startsWith('https://api.github.com/') && (c.method ?? 'GET') === 'GET' && !Object.keys(c.headers ?? {}).some(h => h.toLowerCase() === 'authorization')
  if (own) {
    const res = await fetch(c.url, { cache: 'no-store', headers: { ...c.headers, Authorization: `Bearer ${await token()}` } })
    return read(res.status, await res.text())
  }
  const res = await fetch('/api/call', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
    body: JSON.stringify(c),
  })
  const r = (await res.json().catch(() => ({ error: `no answer (${res.status})` }))) as { error?: string; status: number; text: string }
  if (r.error) throw new Error(r.error)
  return read(r.status, r.text)
}

function read(status: number, text: string): unknown {
  let j: any
  try {
    j = JSON.parse(text)
  } catch {
    throw new Error(`it answered ${status}, and not in JSON`)
  }
  if (status < 200 || status > 299) {
    const said = [j?.error?.message, j?.errors?.[0]?.message, j?.errors?.[0], j?.detail, j?.message, j?.error].find(m => typeof m === 'string')
    throw new Error(said ? `${status}: ${said}` : `it answered ${status}`)
  }
  return j
}

export async function head(): Promise<string> {
  const ref = await ok(await gh(`/git/ref/heads/${BRANCH}`))
  return ref.object.sha
}

// How many commits since `base` changed data/.
export async function incoming(base: string): Promise<number> {
  const remote = await head()
  if (remote === base) return 0
  const cmp = await ok(await gh(`/compare/${base}...${remote}`))
  const fresh = new Set((cmp.commits as { sha: string }[]).map(c => c.sha))
  const touched = (await ok(
    await gh(`/commits?sha=${remote}&path=${DIR.slice(0, -1)}&per_page=100`),
  )) as { sha: string }[]
  return touched.filter(c => fresh.has(c.sha)).length
}

function decode(b64: string): string {
  const bin = atob(b64.replace(/\n/g, ''))
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))
}

// The data files at a commit. Blobs already held (by sha) are not fetched again.
export async function readFiles(
  commit: string,
  cache: Record<string, string>,
): Promise<{ files: Files; shas: Record<string, string> }> {
  const c = await ok(await gh(`/git/commits/${commit}`))
  const tree = await ok(await gh(`/git/trees/${c.tree.sha}?recursive=1`))
  const files: Files = {}
  const shas: Record<string, string> = {}
  await Promise.all(
    (tree.tree as { path: string; sha: string; type: string }[])
      .filter(e => e.type === 'blob' && e.path.startsWith(DIR))
      .map(async e => {
        const name = e.path.slice(DIR.length) as FileName
        if (!FILES.includes(name)) return
        shas[e.sha] = cache[e.sha] ?? decode((await ok(await gh(`/git/blobs/${e.sha}`))).content)
        files[name] = shas[e.sha]
      }),
  )
  return { files, shas }
}

// One commit on top of parent with the changed files. On main, throws
// ConflictError if main moved meanwhile, so the caller can try again. Any other
// branch name is created new, pointing at the commit.
export async function commit(
  parent: string,
  changed: Files,
  message: string,
  branch = BRANCH,
): Promise<string> {
  const c = await ok(await gh(`/git/commits/${parent}`))
  const tree = await ok(
    await gh('/git/trees', {
      method: 'POST',
      body: JSON.stringify({
        base_tree: c.tree.sha,
        tree: Object.entries(changed).map(([name, content]) => ({
          path: DIR + name,
          mode: '100644',
          type: 'blob',
          content,
        })),
      }),
    }),
  )
  const made = await ok(
    await gh('/git/commits', {
      method: 'POST',
      body: JSON.stringify({ message, tree: tree.sha, parents: [parent] }),
    }),
  )
  if (branch !== BRANCH) {
    await ok(
      await gh('/git/refs', {
        method: 'POST',
        body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: made.sha }),
      }),
    )
    return made.sha
  }
  const res = await gh(`/git/refs/heads/${BRANCH}`, {
    method: 'PATCH',
    body: JSON.stringify({ sha: made.sha, force: false }),
  })
  if (res.status === 422 || res.status === 409) throw new ConflictError('branch moved')
  await ok(res)
  return made.sha
}
