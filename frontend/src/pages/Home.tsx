import { useEffect, useState } from 'react'
import { apiGet, ApiError } from '../lib/api'

type State = { kind: 'loading' } | { kind: 'ok' } | { kind: 'error'; message: string }

export default function Home() {
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    const ctrl = new AbortController()
    apiGet<unknown>('/api/health', ctrl.signal)
      .then(() => setState({ kind: 'ok' }))
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setState({ kind: 'error', message: e instanceof ApiError ? e.message : 'Unexpected error.' })
      })
    return () => ctrl.abort()
  }, [])

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-serif text-2xl sm:text-3xl font-bold">Delhi hospital resources, at a glance</h1>
      <div className="rounded-xl border border-line bg-white p-4" aria-live="polite">
        <h2 className="font-serif text-lg font-bold">Setup check</h2>
        {state.kind === 'loading' && <p className="text-coffee">Checking the API...</p>}
        {state.kind === 'ok' && <p>API connected.</p>}
        {state.kind === 'error' && <p className="text-burgundy font-semibold">API not reachable: {state.message} Is wrangler dev running?</p>}
      </div>
    </div>
  )
}
