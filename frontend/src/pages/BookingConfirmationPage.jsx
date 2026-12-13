import { FiCheck } from 'react-icons/fi'
import { Link, useLocation } from 'react-router-dom'
import SiteLayout from '../components/SiteLayout'
import { formatEventDate, formatPrice } from '../utils/formatEvent'

function BookingConfirmationPage() {
  const { state } = useLocation()
  const booking = state?.booking
  const event = state?.event

  return (
    <SiteLayout>
      <main className="mx-auto max-w-2xl px-5 py-12 sm:px-8 sm:py-16">
        <section className="rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-panel sm:p-10">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-700">
            <FiCheck size={26} />
          </span>
          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">
            Booking confirmed
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">
            You’re going!
          </h1>
          {booking && event ? (
            <div className="mt-7 rounded-xl bg-slate-50 p-5 text-left">
              <h2 className="font-semibold text-ink">{event.eventName}</h2>
              <p className="mt-2 text-sm text-slate-500">
                {formatEventDate(event.eventDate)} · {event.eventTime} · {event.venue}
              </p>
              <div className="mt-4 flex justify-between border-t border-slate-200 pt-4 text-sm">
                <span>{booking.tickets} ticket(s)</span>
                <strong>{formatPrice(booking.totalPrice)}</strong>
              </div>
              {booking._id && (
                <p className="mt-3 text-xs text-slate-400">
                  Booking reference: {booking._id}
                </p>
              )}
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">
              Your booking is saved. View your bookings for the latest details.
            </p>
          )}
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              to="/bookings"
              className="rounded-lg bg-violet-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"
            >
              View my bookings
            </Link>
            <Link
              to="/events"
              className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-violet-900 hover:bg-slate-50"
            >
              Explore more events
            </Link>
          </div>
        </section>
      </main>
    </SiteLayout>
  )
}

export default BookingConfirmationPage
