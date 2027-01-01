import '../styles/habits.css'
import '../styles/settings.css'
import { useState } from 'react'
import { askDays, countToday, flat, hasKey, keep, lookBack, newest, useCounting } from '../lib/count.ts'
import { shortDate, today } from '../lib/dates.ts'
import { leave } from '../lib/github.ts'
import { forget, keyOf, lastOf, saveKey, saveLast } from '../lib/keys.ts'
import { KINDS, type Source, leaks, metricName } from '../lib/sources.ts'
import { type Reading, say } from '../lib/stats.ts'
import { current, dispatch, useStore } from '../lib/store.ts'
import { Head } from '../ui/Head.tsx'

const NONE = { on: false, list: [] }
const put = (list: Source[], on = true) => dispatch({ type: 'sources', sources: { on, list } })
const list = () => current().sources?.list ?? []

const lines = (r: Reading) => Object.entries(r).flatMap(([place, ms]) => Object.entries(ms).map(([m, n]) => ({ name: `${place} ${m}`, n: say(n, m) })))

function KeyField({ hint, value, onChange }: { hint: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field">
      <span>{hint}</span>
      <input type="password" autoComplete="off" spellCheck={false} value={value} onChange={e => onChange(e.target.value.trim())} />
    </label>
  )
}

function OpenSource({ source, close }: { source: Source; close: () => void }) {
  const [key, setKey] = useState('')
  const busy = useCounting()
  const last = lastOf(source.id)
  return (
    <div className="open hand">
      <div className="entry">
        {source.account} · {KINDS[source.kind]?.name ?? source.kind}
      </div>
      {last?.failed && <p className="m failed">{last.failed}</p>}
      <KeyField hint={keyOf(source.id) ? 'a new key, if it changed' : 'its key. It stays on this device'} value={key} onChange={setKey} />
      <div className="actions">
        <button
          className="tap"
          disabled={busy || (!key && !hasKey(source))}
          onClick={() => {
            // listed without a key until now: its weeks gone by are asked for too
            const first = !!key && !keyOf(source.id)
            if (key) saveKey(source.id, key.trim())
            setKey('')
            countToday(true).then(() => first && lastOf(source.id)?.failed === undefined && lookBack(source))
          }}
        >
          <span className="pb s">{busy ? 'counting…' : 'count now'}</span>
        </button>
      </div>
      <div className="smalls">
        <button className="ul" onClick={close}>
          close
        </button>
        <button
          className="ul"
          onClick={() => {
            forget(source.id)
            put(list().filter(s => s.id !== source.id))
          }}
        >
          remove
        </button>
      </div>
    </div>
  )
}

function standing(s: Source): string {
  const last = lastOf(s.id)
  if (!hasKey(s)) return 'no key on this device'
  if (!last) return 'not counted yet'
  if (last.failed) return "didn't answer"
  return last.day === today() ? 'counted today' : shortDate(last.day)
}

function Listed({ sources }: { sources: Source[] }) {
  const [open, setOpen] = useState<string | null>(null)
  useCounting()
  return (
    <section className="group">
      <div className="gh">
        <h2>sources</h2>
        <span>{sources.length || ''}</span>
      </div>
      {!sources.length && <p className="m">none yet. Each is asked once a day, while the app is open.</p>}
      {sources.map(s =>
        s.id === open ? (
          <OpenSource key={s.id} source={s} close={() => setOpen(null)} />
        ) : (
          <button key={s.id} className="srow" onClick={() => setOpen(s.id)}>
            <span>
              {s.account} <span className="m">{s.place ?? KINDS[s.kind]?.name ?? s.kind}</span>
            </span>
            <span className="m">{standing(s)}</span>
          </button>
        ),
      )}
    </section>
  )
}

function AddSource() {
  const [kind, setKind] = useState('')
  const [account, setAccount] = useState('')
  const [place, setPlace] = useState('')
  const [key, setKey] = useState('')
  const [more, setMore] = useState<Record<string, string>>({})
  const [found, setFound] = useState<Record<string, Reading> | null>(null)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const k = KINDS[kind]
  const fresh = () => (setFound(null), setSaid(''))
  const source = (): Source => ({
    id: `${kind}-${Date.now().toString(36)}`,
    kind,
    account: metricName(account),
    ...(kind === 'own' && { place: metricName(place) }),
    ...(k.asks.length > 0 && { with: Object.fromEntries([...k.asks.map(a => [a.name, (more[a.name] ?? '').trim()]), ['locked', kind === 'endpoint' && key ? 'yes' : '']].filter(([, v]) => v)) }),
  })
  const ready = k && metricName(account) && (kind !== 'own' || metricName(place)) && (k.open || key) && k.asks.every(a => a.optional || more[a.name]?.trim())
  // A key written into the call would go to the repo with it.
  const leak = leaks((kind === 'own' ? more.curl : kind === 'endpoint' ? more.url : '') ?? '')

  const attempt = async () => {
    setBusy(true)
    fresh()
    try {
      setFound(await askDays(source(), key))
    } catch (e) {
      setSaid(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }
  const add = () => {
    const s = source()
    if (key) saveKey(s.id, key)
    put([...list(), s])
    keep(Object.fromEntries(Object.entries(found!).map(([d, r]) => [d, flat(s.account, r)])))
    saveLast(s.id, { day: newest(found!) })
    lookBack(s)
    setKind('')
    setPlace('')
    setKey('')
    setMore({})
    fresh()
  }

  return (
    <form
      className="group newsource"
      onSubmit={e => {
        e.preventDefault()
        if (found) add()
        else attempt()
      }}
    >
      <div className="gh">
        <h2>add a source</h2>
      </div>
      <div className="seg kinds" role="group" aria-label="Kind">
        {Object.entries(KINDS).map(([id, x]) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === kind}
            onClick={() => {
              setKind(id === kind ? '' : id)
              setKey('')
              setMore({})
              fresh()
            }}
          >
            {x.name}
          </button>
        ))}
      </div>
      {k && (
        <>
          <label className="field">
            <span>account: the name its numbers stand under</span>
            <input value={account} onChange={e => (setAccount(e.target.value), fresh())} />
          </label>
          {kind === 'own' && (
            <label className="field">
              <span>place: a site, a shop, a newsletter</span>
              <input value={place} onChange={e => (setPlace(e.target.value), fresh())} />
            </label>
          )}
          {k.asks.map(a => (
            <label key={a.name} className="field">
              <span>
                {a.label}
                {a.optional && ', if you like'}
              </span>
              {a.long ? (
                <textarea rows={a.name === 'curl' ? 5 : 3} spellCheck={false} autoCapitalize="off" placeholder={a.hint} value={more[a.name] ?? ''} onChange={e => (setMore({ ...more, [a.name]: e.target.value }), fresh())} />
              ) : (
                <input spellCheck={false} autoCapitalize="off" placeholder={a.hint} value={more[a.name] ?? ''} onChange={e => (setMore({ ...more, [a.name]: e.target.value }), fresh())} />
              )}
            </label>
          ))}
          {kind === 'endpoint' && <p className="m">it answers in JSON: {'{"instagram": {"followers": 1204}}'}, or one of those for each day.</p>}
          <KeyField hint={k.key} value={key} onChange={v => (setKey(v), fresh())} />
          <p className="m">the key stays on this device. What you typed above it syncs to your repo.</p>
          {leak && <p className="m failed">there seems to be a key in that. {kind === 'own' ? 'Write {{key}} there and put it in the key field.' : 'Put it in the key field.'}</p>}
          {said && (
            <p className="m failed" role="alert">
              {said}
            </p>
          )}
          {found && (
            <div role="status">
              {lines(found[newest(found)]).map(l => (
                <div key={l.name} className="srow">
                  <span>{l.name}</span>
                  <span>{l.n}</span>
                </div>
              ))}
            </div>
          )}
          <div className="right">
            <button type="submit" className="pb" disabled={!ready || busy || leak}>
              {busy ? 'asking…' : found ? 'add' : 'try it'}
            </button>
          </div>
        </>
      )}
    </form>
  )
}

export function Settings() {
  const sources = useStore(s => s.view.sources) ?? NONE
  return (
    <div className="scroll">
      <Head back={['dashboard', '#/dashboard']} name="settings" />
      <div className="work settings">
        <div className="col">
          <section className="group">
            <div className="gh">
              <h2>stats</h2>
              <div className="seg" role="group" aria-label="Stats on the dashboard">
                {[false, true].map(on => (
                  <button
                    key={String(on)}
                    aria-pressed={sources.on === on}
                    onClick={() => {
                      if (on === sources.on) return
                      put(sources.list, on)
                      if (on) countToday()
                    }}
                  >
                    {on ? 'on' : 'off'}
                  </button>
                ))}
              </div>
            </div>
            <p className="m">daily numbers on the dashboard, from the accounts you choose.</p>
          </section>
          {sources.on && <Listed sources={sources.list} />}
          <section className="group">
            <div className="gh">
              <h2>mcos</h2>
            </div>
            <div className="smalls">
              <a className="ul" href="/how/">
                how it works
              </a>
              <button className="ul" onClick={leave}>
                sign out
              </button>
            </div>
          </section>
        </div>
        {sources.on && (
          <div className="col">
            <AddSource />
          </div>
        )}
      </div>
    </div>
  )
}
