import { useEffect, useState } from 'react'
import { FiArrowLeft, FiCalendar, FiMapPin, FiUsers } from 'react-icons/fi'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import SiteLayout from '../components/SiteLayout'
import { useAuth } from '../context/useAuth'
import { useEventHasStarted } from '../hooks/useEventHasStarted'
import { bookEvent, getEvent } from '../services/eventApi'
import { formatEventDate, formatPrice } from '../utils/formatEvent'

function EventDetailsPage() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, isAuthenticated } = useAuth()
  const [event, setEvent] = useState(null)
  const [tickets, setTickets] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [isBooking, setIsBooking] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const eventHasStarted = useEventHasStarted(event)

  useEffect(() => {
    let active = true
    getEvent(id)
      .then((result) => {
        if (active) setEvent(result)
      })
      .catch((error) => {
        if (active) {
          setErrorMessage(
            error.response?.data?.message || 'Event details could not be loaded.',
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [id])

  const handleBooking = async (submitEvent) => {
    submitEvent.preventDefault()
    setErrorMessage('')

    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } })
      return
    }
    if (user?.role !== 'customer') {
      setErrorMessage('Only customer accounts can book tickets.')
      return
    }
    if (eventHasStarted) {
      setErrorMessage('This event has already started.')
      return
    }

    const quantity = Number(tickets)
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      setErrorMessage('Choose a positive whole number of tickets.')
      return
    }

    setIsBooking(true)
    try {
      const booking = await bookEvent(id, quantity)
      navigate('/bookings/confirmation', {
        state: { booking, event },
      })
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Booking could not be completed. Please try again.',
      )
    } finally {
      setIsBooking(false)
    }
  }

  return (
    <SiteLayout>
      <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-12">
        <Link
          to="/events"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-violet-900 hover:underline"
        >
          <FiArrowLeft size={16} />
          Back to events
        </Link>
        {errorMessage && (
          <p role="alert" className="mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorMessage}
          </p>
        )}
        {isLoading ? (
          <p role="status" className="py-16 text-center text-sm text-slate-500">
            Loading event…
          </p>
        ) : event ? (
          <div className="grid gap-8 lg:grid-cols-[1.4fr_0.8fr]">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
              <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-800">
                {event.category}
              </span>
              <h1 className="mt-5 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                {event.eventName}
              </h1>
              <p className="mt-2 text-sm text-slate-500">{event.eventCode}</p>
              <div className="mt-8 space-y-4 border-t border-slate-100 pt-6 text-sm text-slate-600">
                <p className="flex items-center gap-3">
                  <FiCalendar className="text-violet-800" />
                  {formatEventDate(event.eventDate)} · {event.eventTime}
                </p>
                <p className="flex items-center gap-3">
                  <FiMapPin className="text-violet-800" />
                  {event.venue}
                </p>
                <p className="flex items-center gap-3">
                  <FiUsers className="text-violet-800" />
                  {event.availableSeats} of {event.totalSeats} seats available
                </p>
              </div>
            </section>

            <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <p className="text-sm text-slate-500">Ticket price</p>
              <p className="mt-1 text-2xl font-semibold text-violet-900">
                {formatPrice(event.ticketPrice)}
                <span className="ml-1 text-sm font-normal text-slate-500">/ ticket</span>
              </p>
              {user?.role === 'customer' ? (
                <form onSubmit={handleBooking} className="mt-6 space-y-4">
                  <label htmlFor="tickets" className="block text-sm font-medium text-slate-700">
                    Tickets
                  </label>
                  <input
                    id="tickets"
                    name="tickets"
                    type="number"
                    min="1"
                    max={event.availableSeats}
                    step="1"
                    value={tickets}
                    onChange={(inputEvent) => setTickets(inputEvent.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700 focus:ring-4 focus:ring-violet-700/10"
                  />
                  <p className="text-sm text-slate-500">
                    Estimated total:{' '}
                    <strong className="text-ink">
                      {formatPrice(event.ticketPrice * Number(tickets || 0))}
                    </strong>
                  </p>
                  <button
                    type="submit"
                    disabled={isBooking || event.availableSeats < 1 || eventHasStarted}
                    className="w-full rounded-lg bg-violet-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isBooking ? 'Booking…' : 'Book tickets'}
                  </button>
                </form>
              ) : (
                <div className="mt-6 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                  {isAuthenticated ? (
                    'Only customer accounts can book tickets.'
                  ) : (
                    <>
                      <Link
                        to="/login"
                        state={{ from: location }}
                        className="font-semibold text-violet-900 underline underline-offset-2"
                      >
                        Sign in
                      </Link>{' '}
                      as a customer to book this event.
                    </>
                  )}
                </div>
              )}
            </aside>
          </div>
        ) : null}
      </main>
    </SiteLayout>
  )
}

export default EventDetailsPage
