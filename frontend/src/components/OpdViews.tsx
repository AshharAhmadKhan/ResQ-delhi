import { useEffect, useState } from 'react'

type OpdRow = {
  id: number
  hospital_id: number
  department_id: number | null
  clinic_type: 'morning' | 'special'
  day_of_week: number
  registration_start: string
  registration_end: string
  notes: string | null
  source_url: string
  verified_on: string
  department_name: string | null
}

const API = ((import.meta.env.VITE_API_URL as string | undefined) ?? 'http://127.0.0.1:8787').replace(/\/$/, '')
const DAY = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function useOpd(hospitalId: number): 'loading' | 'error' | OpdRow[] {
  const [result, setResult] = useState<{ id: number; rows: OpdRow[] | null } | null>(null)
  useEffect(() => {
    let cancelled = false
    fetch(`${API}/api/hospitals/${hospitalId}/opd`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status))
        return r.json()
      })
      .then((b) => {
        if (!cancelled) setResult({ id: hospitalId, rows: Array.isArray(b?.data) ? (b.data as OpdRow[]) : null })
      })
      .catch(() => {
        if (!cancelled) setResult({ id: hospitalId, rows: null })
      })
    return () => {
      cancelled = true
    }
  }, [hospitalId])
  if (!result || result.id !== hospitalId) return 'loading'
  return result.rows ?? 'error'
}

function fmt(t: string): string {
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

function dayRanges(days: number[]): string {
  const d = [...new Set(days)].sort((a, b) => a - b)
  const out: string[] = []
  let i = 0
  while (i < d.length) {
    let j = i
    while (j + 1 < d.length && d[j + 1] === d[j] + 1) j++
    if (j === i) out.push(DAY[d[i]])
    else if (j - i === 1) out.push(`${DAY[d[i]]}, ${DAY[d[j]]}`)
    else out.push(`${DAY[d[i]]}–${DAY[d[j]]}`)
    i = j + 1
  }
  return out.join(', ')
}

type Group = { start: string; end: string; days: number[] }
function groups(rows: OpdRow[]): Group[] {
  const m = new Map<string, Group>()
  for (const r of rows) {
    const k = `${r.registration_start}|${r.registration_end}`
    const g = m.get(k) ?? { start: r.registration_start, end: r.registration_end, days: [] }
    g.days.push(r.day_of_week)
    m.set(k, g)
  }
  return [...m.values()].sort((a, b) => Math.min(...a.days) - Math.min(...b.days))
}
const line = (g: Group) => `${dayRanges(g.days)}: ${fmt(g.start)} to ${fmt(g.end)}`
const isHttpUrl = (u: string) => /^https?:\/\//i.test(u)

export function OpdSection({ hospitalId }: { hospitalId: number }) {
  const data = useOpd(hospitalId)
  if (data === 'loading') return <p className="text-coffee">Loading OPD schedule…</p>
  if (data === 'error') return <p role="alert" className="text-burgundy">Could not load the OPD schedule. Please try again later.</p>
  if (data.length === 0) return <p className="text-coffee">No OPD schedule has been added for this hospital yet. Confirm timings by phone.</p>

  const wide = data.filter((r) => r.department_id == null)
  const depts = data.filter((r) => r.department_id != null)
  const notes = [...new Set(wide.map((r) => r.notes).filter((n): n is string => !!n))]
  const sources = [...new Set(data.map((r) => r.source_url).filter(isHttpUrl))]
  const checked = data.map((r) => r.verified_on).sort().slice(-1)[0]
  const deptNames = [...new Set(depts.map((r) => r.department_name ?? 'Department'))].sort()

  return (
    <div className="flex flex-col gap-4">
      {(['morning', 'special'] as const).map((type) => {
        const g = groups(wide.filter((r) => r.clinic_type === type))
        if (g.length === 0) return null
        return (
          <div key={type}>
            <h3 className="font-semibold">{type === 'morning' ? 'Registration hours' : 'Special and afternoon clinics'}</h3>
            <ul className="list-disc pl-5">
              {g.map((x) => <li key={x.start + x.end}>{line(x)}</li>)}
            </ul>
          </div>
        )
      })}
      {deptNames.map((name) => (
        <div key={name}>
          <h3 className="font-semibold">{name}</h3>
          <ul className="list-disc pl-5">
            {(['morning', 'special'] as const).flatMap((type) =>
              groups(depts.filter((r) => (r.department_name ?? 'Department') === name && r.clinic_type === type)).map((x) => (
                <li key={type + x.start + x.end}>{type === 'special' ? 'Special clinic, ' : ''}{line(x)}</li>
              )),
            )}
          </ul>
        </div>
      ))}
      {notes.length > 0 && (
        <ul className="text-sm text-coffee flex flex-col gap-1">
          {notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
      <p className="text-sm text-coffee">
        Timings are taken from the hospital's published schedule (checked {checked}) and may change.
        {sources.map((s, i) => (
          <span key={s}> {i === 0 ? 'Source: ' : ''}<a className="underline text-burgundy" href={s} target="_blank" rel="noopener noreferrer">link {i + 1}</a></span>
        ))}
        {' '}Confirm by phone before travelling.
      </p>
    </div>
  )
}

export function OpdCompareCell({ hospitalId }: { hospitalId: number }) {
  const data = useOpd(hospitalId)
  if (data === 'loading') return <span className="text-coffee">Loading…</span>
  if (data === 'error') return <span className="text-burgundy">Could not load</span>
  const wide = data.filter((r) => r.department_id == null)
  if (wide.length === 0) return <span className="text-coffee">Not added yet</span>
  return (
    <div className="flex flex-col gap-1">
      {(['morning', 'special'] as const).map((type) => {
        const g = groups(wide.filter((r) => r.clinic_type === type))
        if (g.length === 0) return null
        return (
          <div key={type}>
            <span className="font-semibold">{type === 'morning' ? 'Registration' : 'Special clinics'}</span>
            {g.map((x) => <div key={x.start + x.end}>{line(x)}</div>)}
          </div>
        )
      })}
      <span className="text-xs text-coffee">Details on the hospital page.</span>
    </div>
  )
}
