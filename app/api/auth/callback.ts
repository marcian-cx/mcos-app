/// <reference types="@vercel/node" />

// Trades a GitHub sign-in code, or a refresh token, for an access token.
// The client secret stays here; the browser never sees it. The client id comes
// from the app's config.ts, and GitHub refuses one that doesn't match the secret.

export const config = { runtime: 'edge' }

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

export default async function handler(req: Request) {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const clientSecret = process.env.GITHUB_CLIENT_SECRET
  if (!clientSecret) return json({ error: 'Server misconfigured' }, 500)

  const { client_id, code, refresh_token } = (await req.json()) as {
    client_id?: string
    code?: string
    refresh_token?: string
  }
  const grant = refresh_token ? { grant_type: 'refresh_token', refresh_token } : { code }

  const ghRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id, client_secret: clientSecret, ...grant }),
  })
  return json(await ghRes.json(), ghRes.status)
}
