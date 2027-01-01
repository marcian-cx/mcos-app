/// <reference types="@vercel/node" />

// Passes one call on to an API that a browser may not call directly, and hands back its answer. It keeps nothing and logs nothing.
// Only for someone who can write to this copy's repo: it asks GitHub first.

import { OWNER, REPO } from '../src/config.ts'

export const config = { runtime: 'edge' }

const MAX = 2_000_000
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

// who was let in lately, by a hash of their token, so a count of ten calls asks GitHub once
const known = new Map<string, number>()
async function allowed(auth: string | null): Promise<boolean> {
  if (!auth?.startsWith('Bearer ')) return false
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(auth)))].join()
  if ((known.get(hash) ?? 0) > Date.now()) return true
  const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}`, { headers: { Authorization: auth, Accept: 'application/vnd.github+json', 'User-Agent': 'mcos' } })
  if (!res.ok || !(await res.json()).permissions?.push) return false
  known.set(hash, Date.now() + 5 * 60_000)
  return true
}

/** A public https address by name: no numbers for a host, no port, nothing local. */
export function fit(address: string): URL | null {
  let url: URL
  try {
    url = new URL(address)
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return null
  if (!/^([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(host) || /(^|\.)(localhost|local|internal|lan|home|arpa)$/.test(host)) return null
  return url
}

export default async function handler(req: Request) {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  if (!(await allowed(req.headers.get('authorization')))) return json({ error: 'sign in first' }, 401)
  const { url: address, method = 'GET', headers = {}, body } = (await req.json()) as { url?: string; method?: string; headers?: Record<string, string>; body?: string }
  const url = fit(address ?? '')
  if (!url) return json({ error: 'only public https addresses' }, 400)
  if (method !== 'GET' && method !== 'POST') return json({ error: 'only GET and POST' }, 400)
  try {
    // A redirect is not followed: it could carry the key somewhere else.
    const res = await fetch(url, { method, headers: { 'User-Agent': 'mcos', ...headers }, body: method === 'POST' ? body : undefined, redirect: 'manual', signal: AbortSignal.timeout(20_000) })
    const text = await res.text()
    if (text.length > MAX) return json({ error: 'its answer is too long' }, 502)
    return json({ status: res.status, text })
  } catch {
    return json({ error: "it didn't answer" }, 502)
  }
}
