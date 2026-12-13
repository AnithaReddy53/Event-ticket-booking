import { FiCalendar, FiMapPin, FiUsers } from 'react-icons/fi'
import { Link } from 'react-router-dom'
import { formatEventDate, formatPrice } from '../utils/formatEvent'

function EventCard({ event }) {
  return (
    <article className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-violet-900/20 hover:shadow-panel">
      <div className="flex items-start justify-between gap-3">
        <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-800">
          {event.category}
        </span>
        <span className="text-xs font-medium text-slate-400">{event.eventCode}</span>
      </div>
      <h2 className="mt-4 text-xl font-semibold tracking-tight text-ink">
        {event.eventName}
      </h2>
      <div className="mt-4 space-y-2 text-sm text-slate-500">
        <p className="flex items-center gap-2">
          <FiCalendar aria-hidden="true" size={15} />
          {formatEventDate(event.eventDate)} · {event.eventTime}
        </p>
        <p className="flex items-center gap-2">
          <FiMapPin aria-hidden="true" size={15} />
          {event.venue}
        </p>
        <p className="flex items-center gap-2">
          <FiUsers aria-hidden="true" size={15} />
          {event.availableSeats} seats available
        </p>
      </div>
      <div className="mt-auto flex items-end justify-between gap-3 pt-6">
        <p className="font-semibold text-violet-900">{formatPrice(event.ticketPrice)}</p>
        <Link
          to={`/events/${event._id}`}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-violet-900 transition hover:border-violet-900 hover:bg-violet-900 hover:text-white"
        >
          View event
        </Link>
      </div>
    </article>
  )
}

export default EventCard
