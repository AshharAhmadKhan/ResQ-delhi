import { NavLink, Outlet } from 'react-router'
import { ICU_DASHBOARD_URL } from '../lib/officialLinks'

const links = [
  { to: '/', label: 'Home', end: true },
  { to: '/hospitals', label: 'Hospitals', end: false },
  { to: '/compare', label: 'Compare', end: false },
  { to: '/queue', label: 'Queue (prototype)', end: false },
]

export default function Layout() {
  return (
    <div className="min-h-screen flex flex-col">
      <div role="note" className="bg-burgundy text-cream text-xs sm:text-sm px-4 py-2.5 text-center">
        Information is compiled from public sources and may be outdated. Confirm by phone before
        travelling or transferring a patient. In an emergency call{' '}
        <a href="tel:102" className="font-bold underline">102</a>
        {' / '}
        <a href="tel:112" className="font-bold underline">112</a>.
      </div>
      <header className="border-b border-line bg-cream">
        <div className="mx-auto max-w-6xl px-4 pt-2 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <NavLink to="/" className="font-serif text-2xl font-bold py-1 w-fit">
            Res<span className="text-burgundy">Q</span>
          </NavLink>
          <nav aria-label="Main" className="flex gap-1 overflow-x-auto -mx-1">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  'min-h-11 px-3 inline-flex items-center whitespace-nowrap text-sm font-semibold border-b-4 ' +
                  (isActive ? 'border-burgundy text-burgundy' : 'border-transparent text-coffee hover:text-coffee-dark')
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Outlet />
      </main>
      <footer className="border-t border-line text-xs text-coffee px-4 py-4 text-center">
        ResQ is an information tool, not an emergency service. Data comes from public sources and is entered manually.{' '}
        <a href={ICU_DASHBOARD_URL} target="_blank" rel="noopener noreferrer" className="underline">
          Official Delhi ICU dashboard
        </a>
      </footer>
    </div>
  )
}
