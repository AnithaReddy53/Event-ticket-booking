import { useEffect, useState } from 'react'
import { FiCalendar, FiGrid, FiTag, FiUsers } from 'react-icons/fi'
import { Link } from 'react-router-dom'
import SiteLayout from '../components/SiteLayout'
import { getAdminDashboard } from '../services/bookingApi'
import { formatEventDate, formatPrice } from '../utils/formatEvent'

function AdminDashboardPage() {
  const [dashboard, setDashboard] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    let active = true
    getAdminDashboard()
      .then((result) => {
        if (active) setDashboard(result)
      })
      .catch((error) => {
        if (active) {
          setErrorMessage(
            error.response?.data?.message ||
              'Dashboard data could not be loaded. Please try again.',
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

  const statistics = dashboard?.statistics
  const statisticCards = statistics
    ? [
        {
          label: 'Total events',
          value: statistics.totalEvents.toLocaleString(),
          icon: FiCalendar,
          tone: 'bg-violet-900/5 text-violet-900',
        },
        {
          label: 'Total bookings',
          value: statistics.totalBookings.toLocaleString(),
          icon: FiTag,
          tone: 'bg-orange-50 text-orange-800',
        },
        {
          label: 'Registered customers',
          value: statistics.totalCustomers.toLocaleString(),
          icon: FiUsers,
          tone: 'bg-sky-50 text-sky-800',
        },
        {
          label: 'Confirmed bookings',
          value: statistics.confirmedBookings.toLocaleString(),
          icon: FiTag,
          tone: 'bg-emerald-50 text-emerald-800',
        },
        {
          label: 'Cancelled bookings',
          value: statistics.cancelledBookings.toLocaleString(),
          icon: FiTag,
          tone: 'bg-slate-100 text-slate-600',
        },
        {
          label: 'Confirmed booking revenue',
          value: formatPrice(statistics.confirmedBookingRevenue),
          icon: FiGrid,
          tone: 'bg-amber-50 text-amber-800',
        },
      ]
    : []

  return (
    <SiteLayout>
      <main className="mx-auto max-w-7xl px-5 py-9 sm:px-8 sm:py-12">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
          Admin overview
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">
          Dashboard
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          A current snapshot of events, customers, and ticket bookings.
        </p>

        {errorMessage && (
          <p
            role="alert"
            className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {errorMessage}
          </p>
        )}

        {isLoading ? (
          <p role="status" className="py-12 text-center text-sm text-slate-500">
            Loading dashboard…
          </p>
        ) : statistics ? (
          <>
            <section
              aria-label="Overview statistics"
              className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
            >
              {statisticCards.map(({ label, value, icon: Icon, tone }) => (
                <article
                  key={label}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm text-slate-500">{label}</p>
                      <p className="mt-2 text-2xl font-semibold tracking-tight text-ink">
                        {value}
                      </p>
                    </div>
                    <span
                      className={`grid h-10 w-10 place-items-center rounded-xl ${tone}`}
                    >
                      <Icon size={19} />
                    </span>
                  </div>
                </article>
              ))}
            </section>

            <section className="mt-9 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="font-semibold text-ink">Latest bookings</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    The five most recent customer bookings.
                  </p>
                </div>
              </div>

              {dashboard.latestBookings.length ? (
                <div className="overflow-x-auto">
                  <table className="min-w-[760px] w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th scope="col" className="px-5 py-3 font-semibold">Customer</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Event</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Tickets</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Amount</th>
                        <th scope="col" className="px-5 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dashboard.latestBookings.map((booking) => (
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
                              {booking.event?.venue
                                ? ` · ${booking.event.venue}`
                                : ''}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {formatEventDate(booking.bookingDate)}
                            </p>
                          </td>
                          <td className="px-5 py-4">{booking.tickets}</td>
                          <td className="px-5 py-4 font-medium text-ink">
                            {formatPrice(booking.totalPrice)}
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
                <p className="px-5 py-10 text-center text-sm text-slate-500">
                  No recent bookings.
                </p>
              )}
            </section>

            <section
              aria-label="Admin management links"
              className="mt-6 flex flex-wrap gap-3"
            >
              <Link
                to="/admin/events"
                className="inline-flex items-center gap-2 rounded-lg bg-violet-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800"
              >
                <FiCalendar size={16} />
                Manage Events
              </Link>
              <Link
                to="/admin/bookings"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-violet-900 transition hover:bg-slate-50"
              >
                <FiTag size={16} />
                Manage Bookings
              </Link>
            </section>
          </>
        ) : null}
      </main>
    </SiteLayout>
  )
}

export default AdminDashboardPage
