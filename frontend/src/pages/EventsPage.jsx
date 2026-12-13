import { useCallback, useEffect, useState } from 'react'
import { FiSearch, FiX } from 'react-icons/fi'
import EventCard from '../components/EventCard'
import SiteLayout from '../components/SiteLayout'
import { listEvents, searchEvents } from '../services/eventApi'

const EMPTY_FILTERS = {
  eventName: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
}
const PAGE_SIZE = 12

function EventsPage() {
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [events, setEvents] = useState([])
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  const fetchEvents = useCallback(async (activeFilters, activePage) => {
    setIsLoading(true)
    setErrorMessage('')
    const params = Object.fromEntries(
      Object.entries(activeFilters).filter(([, value]) => value !== ''),
    )
    params.page = activePage
    params.limit = PAGE_SIZE

    try {
      const hasFilters = Object.keys(params).some(
        (key) => !['page', 'limit'].includes(key),
      )
      const result = hasFilters
        ? await searchEvents(params)
        : await listEvents(params)
      setEvents(result.events || [])
      setPagination(result.pagination || null)
    } catch (error) {
      setEvents([])
      setPagination(null)
      setErrorMessage(
        error.response?.data?.message || 'Events could not be loaded. Please try again.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    listEvents({ page: 1, limit: PAGE_SIZE })
      .then((result) => {
        if (active) {
          setEvents(result.events || [])
          setPagination(result.pagination || null)
        }
      })
      .catch((error) => {
        if (active) {
          setEvents([])
          setPagination(null)
          setErrorMessage(
            error.response?.data?.message || 'Events could not be loaded. Please try again.',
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

  useEffect(() => {
    const refreshCurrentEvents = () => {
      void fetchEvents(filters, page)
    }

    window.addEventListener('focus', refreshCurrentEvents)
    return () => {
      window.removeEventListener('focus', refreshCurrentEvents)
    }
  }, [fetchEvents, filters, page])

  const handleChange = (event) => {
    setFilters((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  const handleSearch = (event) => {
    event.preventDefault()
    setPage(1)
    void fetchEvents(filters, 1)
  }

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS)
    setPage(1)
    void fetchEvents(EMPTY_FILTERS, 1)
  }

  const changePage = (nextPage) => {
    setPage(nextPage)
    void fetchEvents(filters, nextPage)
  }

  return (
    <SiteLayout>
      <main className="mx-auto max-w-7xl px-5 py-9 sm:px-8 sm:py-12">
        <section className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
            Find your next moment
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Events worth going out for
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Browse upcoming events, then narrow the list by name, location, date,
            category, or ticket price.
          </p>
        </section>

        <form
          onSubmit={handleSearch}
          className="mb-8 grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="sm:col-span-2">
            <label htmlFor="eventName" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Event name
            </label>
            <input
              id="eventName"
              name="eventName"
              value={filters.eventName}
              onChange={handleChange}
              placeholder="Try a band or show"
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700 focus:ring-4 focus:ring-violet-700/10"
            />
          </div>
          <div>
            <label htmlFor="venue" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Venue
            </label>
            <input
              id="venue"
              name="venue"
              value={filters.venue}
              onChange={handleChange}
              placeholder="City or venue"
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700 focus:ring-4 focus:ring-violet-700/10"
            />
          </div>
          <div>
            <label htmlFor="category" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Category
            </label>
            <select
              id="category"
              name="category"
              value={filters.category}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-700 focus:ring-4 focus:ring-violet-700/10"
            >
              <option value="">All categories</option>
              <option>Concert</option>
              <option>Conference</option>
              <option>Sports</option>
              <option>Theatre</option>
            </select>
          </div>
          <div>
            <label htmlFor="startDate" className="mb-1.5 block text-xs font-semibold text-slate-600">
              From date
            </label>
            <input
              id="startDate"
              name="startDate"
              type="date"
              value={filters.startDate}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700 focus:ring-4 focus:ring-violet-700/10"
            />
          </div>
          <div>
            <label htmlFor="endDate" className="mb-1.5 block text-xs font-semibold text-slate-600">
              To date
            </label>
            <input
              id="endDate"
              name="endDate"
              type="date"
              value={filters.endDate}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700 focus:ring-4 focus:ring-violet-700/10"
            />
          </div>
          <div>
            <label htmlFor="minPrice" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Min price (INR)
            </label>
            <input
              id="minPrice"
              name="minPrice"
              type="number"
              min="0"
              step="0.01"
              value={filters.minPrice}
              onChange={handleChange}
              placeholder="0"
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700 focus:ring-4 focus:ring-violet-700/10"
            />
          </div>
          <div>
            <label htmlFor="maxPrice" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Max price (INR)
            </label>
            <input
              id="maxPrice"
              name="maxPrice"
              type="number"
              min="0"
              step="0.01"
              value={filters.maxPrice}
              onChange={handleChange}
              placeholder="Any"
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700 focus:ring-4 focus:ring-violet-700/10"
            />
          </div>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-violet-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800"
            >
              <FiSearch size={16} />
              Search events
            </button>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              <FiX size={16} />
              Clear
            </button>
          </div>
        </form>

        {errorMessage && (
          <p role="alert" className="mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorMessage}
          </p>
        )}
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-ink">Upcoming events</h2>
          {!isLoading && pagination && (
            <span className="text-sm text-slate-500">{pagination.totalEvents} found</span>
          )}
        </div>
        {isLoading ? (
          <p role="status" className="py-12 text-center text-sm text-slate-500">
            Loading events…
          </p>
        ) : events.length ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {events.map((event) => (
              <EventCard key={event._id} event={event} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <h3 className="font-semibold text-ink">No events match those filters</h3>
            <p className="mt-2 text-sm text-slate-500">
              Try different dates or clear your filters to see all upcoming events.
            </p>
          </div>
        )}
        {pagination?.totalPages > 1 && (
          <div className="mt-8 flex items-center justify-center gap-4">
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => changePage(page - 1)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-sm text-slate-500">
              Page {page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={page >= pagination.totalPages || isLoading}
              onClick={() => changePage(page + 1)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </main>
    </SiteLayout>
  )
}

export default EventsPage
