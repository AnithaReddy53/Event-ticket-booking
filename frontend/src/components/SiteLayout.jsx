import { FiCalendar, FiGrid, FiLogOut, FiTag, FiUser } from 'react-icons/fi'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../context/useAuth'

const linkClass = ({ isActive }) =>
  `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive
      ? 'bg-violet-900/5 text-violet-900'
      : 'text-slate-600 hover:bg-slate-100 hover:text-ink'
  }`

function SiteLayout({ children }) {
  const { user, isAuthenticated, logout } = useAuth()

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <Link
            to="/events"
            className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-violet-900"
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-violet-900 text-coral">
              <FiTag size={18} />
            </span>
            encore
          </Link>
          <nav aria-label="Main navigation" className="flex items-center gap-1">
            <NavLink to="/events" aria-label="Events" className={linkClass}>
              <FiCalendar size={16} />
              <span className="hidden sm:inline">Events</span>
            </NavLink>
            {user?.role === 'customer' && (
              <NavLink to="/bookings" aria-label="My bookings" className={linkClass}>
                <FiTag size={16} />
                <span className="hidden sm:inline">My bookings</span>
              </NavLink>
            )}
            {user?.role === 'admin' && (
              <>
                <NavLink
                  to="/admin/events"
                  aria-label="Manage events"
                  className={linkClass}
                >
                  <FiGrid size={16} />
                  <span className="hidden sm:inline">Manage events</span>
                </NavLink>
                <NavLink
                  to="/admin/bookings"
                  aria-label="Manage bookings"
                  className={linkClass}
                >
                  <FiTag size={16} />
                  <span className="hidden sm:inline">Bookings</span>
                </NavLink>
              </>
            )}
            {isAuthenticated ? (
              <>
                {user?.role === 'admin' && (
                  <NavLink
                    to="/admin"
                    aria-label="Dashboard"
                    className={linkClass}
                  >
                    <FiUser size={16} />
                    <span>Dashboard</span>
                  </NavLink>
                )}
                <button
                  type="button"
                  aria-label="Sign out"
                  onClick={logout}
                  className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-ink"
                >
                  <FiLogOut size={16} />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="rounded-lg bg-violet-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-800"
              >
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>
      {user?.role === 'customer' && user.name && (
        <section
          aria-label="Customer welcome"
          className="mx-auto max-w-7xl px-5 pt-6 sm:px-8 sm:pt-8"
        >
          <div className="rounded-2xl border border-violet-100 bg-white px-5 py-5 shadow-sm sm:px-7">
            <h2 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              Welcome, <span className="text-violet-900">{user.name}</span>!{' '}
              <span aria-hidden="true">👋</span>
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Discover events and manage your bookings.
            </p>
          </div>
        </section>
      )}
      {children}
    </div>
  )
}

export default SiteLayout
