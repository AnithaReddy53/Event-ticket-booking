import { useEffect, useState } from 'react'
import { FiCalendar, FiMapPin, FiTag } from 'react-icons/fi'
import { Link } from 'react-router-dom'
import SiteLayout from '../components/SiteLayout'
import { cancelBooking, getMyBookings } from '../services/bookingApi'
import { useEventHasStarted } from '../hooks/useEventHasStarted'
import { formatEventDate, formatPrice } from '../utils/formatEvent'

function BookingCard({
  booking,
  confirmingId,
  workingId,
  onToggleCancel,
  onCancel,
}) {
  const eventHasStarted = useEventHasStarted(booking.event)

  return (
    <article
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              booking.status === 'confirmed'
                ? 'bg-emerald-50 text-emerald-800'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {booking.status}
          </span>
          <h2 className="mt-3 text-xl font-semibold text-ink">
            {booking.event?.eventName || 'Event details unavailable'}
          </h2>
          <div className="mt-3 space-y-2 text-sm text-slate-500">
            <p className="flex items-center gap-2">
              <FiCalendar size={15} />
              {formatEventDate(booking.event?.eventDate)} ·{' '}
              {booking.event?.eventTime || 'Time to be announced'}
            </p>
            <p className="flex items-center gap-2">
              <FiMapPin size={15} />
              {booking.event?.venue || 'Venue unavailable'}
            </p>
            <p className="flex items-center gap-2">
              <FiTag size={15} />
              {booking.tickets} ticket{booking.tickets === 1 ? '' : 's'} ·{' '}
              {formatPrice(booking.totalPrice)}
            </p>
          </div>
        </div>
        {booking.status === 'confirmed' && !eventHasStarted && (
          <button
            type="button"
            onClick={() => onToggleCancel(booking._id)}
            className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50"
          >
            Cancel booking
          </button>
        )}
      </div>
      {confirmingId === booking._id && !eventHasStarted && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-4">
          <p className="text-sm text-amber-900">
            Cancel this booking? The tickets will be returned if the event
            has not started.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onToggleCancel('')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
            >
              Keep booking
            </button>
            <button
              type="button"
              disabled={workingId === booking._id}
              onClick={() => onCancel(booking._id)}
              className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {workingId === booking._id ? 'Cancelling…' : 'Confirm cancellation'}
            </button>
          </div>
        </div>
      )}
    </article>
  )
}

function BookingsPage() {
  const [bookings, setBookings] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [confirmingId, setConfirmingId] = useState('')
  const [workingId, setWorkingId] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    let active = true
    getMyBookings()
      .then((result) => {
        if (active) setBookings(result)
      })
      .catch((error) => {
        if (active) {
          setErrorMessage(
            error.response?.data?.message || 'Your bookings could not be loaded.',
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const handleCancel = async (bookingId) => {
    setWorkingId(bookingId)
    setErrorMessage('')
    try {
      const updatedBooking = await cancelBooking(bookingId)
      setBookings((current) =>
        current.map((booking) =>
          booking._id === bookingId ? { ...booking, ...updatedBooking } : booking,
        ),
      )
      setConfirmingId('')
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Booking cancellation could not be completed.',
      )
    } finally {
      setWorkingId('')
    }
  }

  return (
    <SiteLayout>
      <main className="mx-auto max-w-5xl px-5 py-9 sm:px-8 sm:py-12">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
          Your plans
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">
          My bookings
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Your ticket details and booking history.
        </p>

        {errorMessage && (
          <p role="alert" className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorMessage}
          </p>
        )}
        {isLoading ? (
          <p role="status" className="py-14 text-center text-sm text-slate-500">
            Loading your bookings…
          </p>
        ) : bookings.length ? (
          <div className="mt-7 space-y-4">
            {bookings.map((booking) => (
              <BookingCard
                key={booking._id}
                booking={booking}
                confirmingId={confirmingId}
                workingId={workingId}
                onToggleCancel={(bookingId) =>
                  setConfirmingId((current) =>
                    current === bookingId ? '' : bookingId,
                  )
                }
                onCancel={handleCancel}
              />
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <h2 className="font-semibold text-ink">No bookings yet</h2>
            <p className="mt-2 text-sm text-slate-500">
              Your next great night out is waiting.
            </p>
            <Link
              to="/events"
              className="mt-5 inline-flex rounded-lg bg-violet-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"
            >
              Browse events
            </Link>
          </div>
        )}
      </main>
    </SiteLayout>
  )
}

export default BookingsPage
