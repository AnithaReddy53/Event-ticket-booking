import { useEffect, useState } from 'react'
import SiteLayout from '../components/SiteLayout'
import { getAdminBookings } from '../services/bookingApi'
import { formatEventDate, formatPrice } from '../utils/formatEvent'

const PAGE_SIZE = 10
const EMPTY_FILTERS = { search: '', status: '' }

function AdminBookingsPage() {
  const [bookings, setBookings] = useState([])
  const [pagination, setPagination] = useState(null)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  const fetchBookings = async (activeFilters, activePage) => {
    setIsLoading(true)
    setErrorMessage('')

    try {
      const result = await getAdminBookings({
        page: activePage,
        limit: PAGE_SIZE,
        ...activeFilters,
      })
      setBookings(result.bookings || [])
      setPagination(result.pagination || null)
    } catch (error) {
      setBookings([])
      setPagination(null)
      setErrorMessage(
        error.response?.data?.message || 'Bookings could not be loaded. Please try again.',
      )
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    getAdminBookings({ page: 1, limit: PAGE_SIZE, ...EMPTY_FILTERS })
      .then((result) => {
        if (active) {
          setBookings(result.bookings || [])
          setPagination(result.pagination || null)
        }
      })
      .catch((error) => {
        if (active) {
          setErrorMessage(
            error.response?.data?.message ||
              'Bookings could not be loaded. Please try again.',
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

  const handleChange = (event) => {
    setFilters((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }))
  }

  const handleSearch = (event) => {
    event.preventDefault()
    setPage(1)
    void fetchBookings(filters, 1)
  }

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS)
    setPage(1)
    void fetchBookings(EMPTY_FILTERS, 1)
  }

  const changePage = (nextPage) => {
    setPage(nextPage)
    void fetchBookings(filters, nextPage)
  }

  return (
    <SiteLayout>
      <main className="mx-auto max-w-7xl px-5 py-9 sm:px-8 sm:py-12">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
          Admin workspace
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">
          Customer bookings
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Review ticket purchases across all customers.
        </p>

        {errorMessage && (
          <p
            role="alert"
            className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {errorMessage}
          </p>
        )}

        <form
          onSubmit={handleSearch}
          className="mt-7 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <label
              htmlFor="booking-search"
              className="mb-1.5 block text-xs font-semibold text-slate-600"
            >
              Search customer name or email
            </label>
            <input
              id="booking-search"
              name="search"
              type="search"
              value={filters.search}
              onChange={handleChange}
              placeholder="Name or email"
              maxLength={100}
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700 focus:ring-4 focus:ring-violet-700/10"
            />
          </div>
          <div className="sm:w-52">
            <label
              htmlFor="booking-status"
              className="mb-1.5 block text-xs font-semibold text-slate-600"
            >
              Booking status
            </label>
            <select
              id="booking-status"
              name="status"
              value={filters.status}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-700 focus:ring-4 focus:ring-violet-700/10"
            >
              <option value="">All statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded-lg bg-violet-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800"
            >
              Apply filters
            </button>
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              Clear
            </button>
          </div>
        </form>

        <section className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
            <h2 className="font-semibold text-ink">All bookings</h2>
            {!isLoading && pagination && (
              <span className="text-sm text-slate-500">
                {pagination.totalBookings} booking
                {pagination.totalBookings === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {isLoading ? (
            <p role="status" className="px-5 py-12 text-center text-sm text-slate-500">
              Loading bookings…
            </p>
          ) : bookings.length ? (
            <div className="overflow-x-auto">
              <table className="min-w-[900px] w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-semibold">Customer</th>
                    <th scope="col" className="px-5 py-3 font-semibold">Event</th>
                    <th scope="col" className="px-5 py-3 font-semibold">Tickets</th>
                    <th scope="col" className="px-5 py-3 font-semibold">Amount</th>
                    <th scope="col" className="px-5 py-3 font-semibold">Booking date</th>
                    <th scope="col" className="px-5 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bookings.map((booking) => (
                    <tr key={booking._id} className="align-top">
                      <td className="px-5 py-4">
                        <p className="font-medium text-ink">
                          {booking.user?.name || 'Customer unavailable'}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {booking.user?.email || '—'}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-ink">
                          {booking.event?.eventName || 'Event unavailable'}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {booking.event?.eventCode || '—'}
                          {booking.event?.venue ? ` · ${booking.event.venue}` : ''}
                        </p>
                        {booking.event?.eventDate && (
                          <p className="mt-1 text-xs text-slate-500">
                            Event date: {formatEventDate(booking.event.eventDate)}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-slate-700">{booking.tickets}</td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-ink">
                          {formatPrice(booking.totalPrice)}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {formatPrice(booking.ticketPriceAtBooking)} each
                        </p>
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {formatEventDate(booking.bookingDate)}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            booking.status === 'confirmed'
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {booking.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-5 py-12 text-center">
              <h3 className="font-semibold text-ink">No bookings found</h3>
              <p className="mt-2 text-sm text-slate-500">
                Try changing your search or status filter.
              </p>
            </div>
          )}
        </section>

        {pagination?.totalPages > 1 && !isLoading && (
          <div className="mt-6 flex items-center justify-center gap-4">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => changePage(page - 1)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-sm text-slate-500">
              Page {page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => changePage(page + 1)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </main>
    </SiteLayout>
  )
}

export default AdminBookingsPage
