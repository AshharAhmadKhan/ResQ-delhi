import { Link } from 'react-router'

const card = 'rounded-xl border border-line bg-white p-4 flex flex-col gap-2'

export default function ForHospitals() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-serif text-2xl sm:text-3xl font-bold">For hospitals</h1>

      <section className={card}>
        <h2 className="font-serif text-xl font-bold">Direct updates: planned, not available yet</h2>
        <p>
          ResQ is an independent project. It is not run by, or connected to, any hospital or government body. Today
          its information is compiled from public sources, so it can be out of date.
        </p>
        <p>
          A later version could let hospital staff publish their own bed, ICU and ventilator figures and OPD
          schedules, with a clear time on every update. That needs a working arrangement with participating
          hospitals, so it is on hold until one is in place.
        </p>
      </section>

      <section className={card}>
        <h2 className="font-serif text-xl font-bold">What this means for you today</h2>
        <ul className="list-disc pl-5 flex flex-col gap-1">
          <li>No hospital login exists yet, and no hospital can change what is shown here.</li>
          <li>Figures marked "Not reported" mean no source has been found, not that nothing is available.</li>
          <li>The queue page is a simulation and is not connected to any hospital.</li>
        </ul>
      </section>

      <section className={card}>
        <h2 className="font-serif text-xl font-bold">Contact</h2>
        <p>A public contact address for hospitals is yet to be added.</p>
      </section>

      <Link to="/hospitals" className="min-h-11 w-fit inline-flex items-center rounded-lg border border-burgundy px-5 font-semibold text-burgundy">
        Back to hospitals
      </Link>
    </div>
  )
}
