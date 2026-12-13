import { useEffect, useState } from 'react'
import { FiEdit2, FiPlus, FiTrash2 } from 'react-icons/fi'
import SiteLayout from '../components/SiteLayout'
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  listEvents,
  updateEvent,
} from '../services/eventApi'
import { getEventStartTimestamp, getKolkataDateAndTime } from '../utils/eventTiming'
import { formatEventDate, formatPrice } from '../utils/formatEvent'

const EMPTY_EVENT = {
  eventCode: '',
  eventName: '',
  venue: '',
  category: 'Concert',
  eventDate: '',
  eventTime: '',
  ticketPrice: '',
  totalSeats: '',
}

function AdminEventsPage() {
  const [events, setEvents] = useState([])
  const [form, setForm] = useState(EMPTY_EVENT)
  const [editingId, setEditingId] = useState('')
  const [seatsToAdd, setSeatsToAdd] = useState({})
  const [deleteCandidate, setDeleteCandidate] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [notice, setNotice] = useState('')
  const { date: today, time: currentTime } = getKolkataDateAndTime()

  const loadEvents = async () => {
    setIsLoading(true)
    try {
      const result = await listEvents({ page: 1, limit: 100 })
      setEvents(result.events || [])
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || 'Events could not be loaded.',
      )
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    listEvents({ page: 1, limit: 100 })
      .then((result) => {
        if (active) setEvents(result.events || [])
      })
      .catch((error) => {
        if (active) {
          setErrorMessage(
            error.response?.data?.message || 'Events could not be loaded.',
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
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setErrorMessage('')
    setNotice('')
    if (!editingId) {
      const eventStart = getEventStartTimestamp(form)
      if (eventStart === null || eventStart <= Date.now()) {
        setErrorMessage('Event date and time must be in the future.')
        return
      }
    }

    setIsSaving(true)
    const payload = {
      ...form,
      ticketPrice: Number(form.ticketPrice),
      totalSeats: Number(form.totalSeats),
    }

    try {
      if (editingId) {
        await updateEvent(editingId, payload)
        setNotice('Event updated.')
      } else {
        await createEvent(payload)
        setNotice('Event created.')
      }
      setEditingId('')
      setForm(EMPTY_EVENT)
      await loadEvents()
    } catch (error) {
      setErrorMessage(error.response?.data?.message || 'Event could not be saved.')
    } finally {
      setIsSaving(false)
    }
  }

  const startEditing = (event) => {
    setEditingId(event._id)
    setForm({
      eventCode: event.eventCode,
      eventName: event.eventName,
      venue: event.venue,
      category: event.category,
      eventDate: String(event.eventDate).slice(0, 10),
      eventTime: event.eventTime,
      ticketPrice: String(event.ticketPrice),
      totalSeats: String(event.totalSeats),
    })
    setNotice('')
    setErrorMessage('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleDelete = async (eventId) => {
    setErrorMessage('')
    setNotice('')
    try {
      await deleteEvent(eventId)
      setDeleteCandidate('')
      setNotice('Event deleted.')
      await loadEvents()
    } catch (error) {
      setErrorMessage(error.response?.data?.message || 'Event could not be deleted.')
    }
  }

  const handleAddSeats = async (eventId) => {
    const seats = Number(seatsToAdd[eventId])
    if (!Number.isSafeInteger(seats) || seats < 1) {
      setErrorMessage('Seats to add must be a positive whole number.')
      return
    }
    setErrorMessage('')
    setNotice('')
    try {
      await addEventSeats(eventId, seats)
      setSeatsToAdd((current) => ({ ...current, [eventId]: '' }))
      setNotice(`${seats} seats added.`)
      await loadEvents()
    } catch (error) {
      setErrorMessage(error.response?.data?.message || 'Seats could not be added.')
    }
  }

  return (
    <SiteLayout>
      <main className="mx-auto max-w-7xl px-5 py-9 sm:px-8 sm:py-12">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-coral">
          Admin workspace
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">
          Event management
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Create events and manage their details and seat capacity.
        </p>

        {errorMessage && (
          <p role="alert" className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorMessage}
          </p>
        )}
        {notice && (
          <p role="status" className="mt-6 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {notice}
          </p>
        )}

        <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-lg font-semibold text-ink">
            {editingId ? 'Update event' : 'Create an event'}
          </h2>
          <form onSubmit={handleSubmit} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="eventCode" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Event code
              </label>
              <input id="eventCode" name="eventCode" value={form.eventCode} onChange={handleChange} required maxLength={50} className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700" />
            </div>
            <div>
              <label htmlFor="eventName" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Event name
              </label>
              <input id="eventName" name="eventName" value={form.eventName} onChange={handleChange} required maxLength={150} className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700" />
            </div>
            <div>
              <label htmlFor="venue" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Venue
              </label>
              <input id="venue" name="venue" value={form.venue} onChange={handleChange} required maxLength={200} className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700" />
            </div>
            <div>
              <label htmlFor="category" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Category
              </label>
              <select id="category" name="category" value={form.category} onChange={handleChange} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-700">
                <option>Concert</option>
                <option>Conference</option>
                <option>Sports</option>
                <option>Theatre</option>
              </select>
            </div>
            <div>
              <label htmlFor="eventDate" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Event date
              </label>
              <input id="eventDate" name="eventDate" type="date" min={editingId ? undefined : today} value={form.eventDate} onChange={handleChange} required className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700" />
            </div>
            <div>
              <label htmlFor="eventTime" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Event time
              </label>
              <input id="eventTime" name="eventTime" type="time" min={!editingId && form.eventDate === today ? currentTime : undefined} value={form.eventTime} onChange={handleChange} required className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700" />
            </div>
            <div>
              <label htmlFor="ticketPrice" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Ticket price (INR)
              </label>
              <input id="ticketPrice" name="ticketPrice" type="number" min="0" step="0.01" value={form.ticketPrice} onChange={handleChange} required className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700" />
            </div>
            <div>
              <label htmlFor="totalSeats" className="mb-1.5 block text-xs font-semibold text-slate-600">
                Total seats
              </label>
              <input id="totalSeats" name="totalSeats" type="number" min="1" step="1" value={form.totalSeats} onChange={handleChange} required className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-700" />
            </div>
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 rounded-lg bg-violet-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                <FiPlus size={16} />
                {isSaving ? 'Saving…' : editingId ? 'Save changes' : 'Create event'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId('')
                    setForm(EMPTY_EVENT)
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold"
                >
                  Stop editing
                </button>
              )}
            </div>
          </form>
          <p className="mt-4 text-xs text-slate-400">
            Available seats are initialized to the total and managed by the booking system.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-lg font-semibold text-ink">Upcoming events</h2>
          {isLoading ? (
            <p role="status" className="py-12 text-center text-sm text-slate-500">
              Loading events…
            </p>
          ) : events.length ? (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              {events.map((event) => (
                <article key={event._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wide text-coral">
                        {event.eventCode} · {event.category}
                      </span>
                      <h3 className="mt-1 text-lg font-semibold text-ink">{event.eventName}</h3>
                      <p className="mt-1 text-sm text-slate-500">
                        {event.venue} · {formatEventDate(event.eventDate)} · {event.eventTime}
                      </p>
                    </div>
                    <p className="text-sm font-semibold text-violet-900">{formatPrice(event.ticketPrice)}</p>
                  </div>
                  <p className="mt-3 text-sm text-slate-500">
                    {event.availableSeats} of {event.totalSeats} seats available
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" onClick={() => startEditing(event)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-violet-900 hover:bg-slate-50">
                      <FiEdit2 size={15} />
                      Edit
                    </button>
                    {deleteCandidate === event._id ? (
                      <>
                        <button type="button" onClick={() => handleDelete(event._id)} className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white">
                          Confirm delete
                        </button>
                        <button type="button" onClick={() => setDeleteCandidate('')} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold">
                          Keep event
                        </button>
                      </>
                    ) : (
                      <button type="button" onClick={() => setDeleteCandidate(event._id)} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">
                        <FiTrash2 size={15} />
                        Delete
                      </button>
                    )}
                  </div>
                  <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4">
                    <div>
                      <label htmlFor={`seats-${event._id}`} className="mb-1 block text-xs font-semibold text-slate-600">
                        Add seats
                      </label>
                      <input
                        id={`seats-${event._id}`}
                        type="number"
                        min="1"
                        step="1"
                        value={seatsToAdd[event._id] || ''}
                        onChange={(inputEvent) => setSeatsToAdd((current) => ({ ...current, [event._id]: inputEvent.target.value }))}
                        className="w-32 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-700"
                      />
                    </div>
                    <button type="button" onClick={() => handleAddSeats(event._id)} className="rounded-lg bg-violet-900 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-800">
                      Add seats
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No upcoming events to manage.
            </p>
          )}
        </section>
      </main>
    </SiteLayout>
  )
}

export default AdminEventsPage
