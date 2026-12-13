import { FiArrowUpRight, FiCalendar, FiDisc, FiMusic } from 'react-icons/fi'
import { Link } from 'react-router-dom'

function AuthLayout({ children, switchHref, switchLabel, switchText }) {
  return (
    <main className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-[minmax(380px,0.92fr)_1.08fr]">
      <aside className="auth-art relative hidden min-h-screen overflow-hidden px-12 py-10 text-white lg:flex lg:flex-col xl:px-16">
        <Link
          to="/login"
          className="relative z-10 inline-flex w-fit items-center gap-3 text-lg font-semibold tracking-tight"
        >
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white/10 text-coral ring-1 ring-white/15">
            <FiDisc size={21} />
          </span>
          encore
        </Link>

        <div className="relative z-10 mt-auto max-w-xl pb-16">
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.24em] text-orange-200">
            Make a night of it
          </p>
          <h2 className="max-w-lg text-5xl font-semibold leading-[1.08] tracking-[-0.045em] xl:text-6xl">
            Find your people. Feel the moment.
          </h2>
          <p className="mt-6 max-w-md text-base leading-7 text-indigo-100/75">
            From intimate live sets to the big nights out, your next story starts
            with a ticket.
          </p>

          <div className="auth-float relative mt-12 h-56 max-w-md">
            <div className="auth-orb absolute left-24 top-0 h-48 w-48 rounded-full opacity-90" />
            <div className="absolute left-2 top-10 h-40 w-40 rounded-full border border-white/10" />
            <div className="absolute left-9 top-[4.25rem] h-28 w-28 rounded-full border border-white/10" />
            <div className="absolute right-0 top-5 w-56 rotate-[5deg] rounded-2xl border border-white/15 bg-white/10 p-4 shadow-2xl backdrop-blur-md">
              <div className="flex items-start justify-between">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-orange-300/20 text-orange-200">
                  <FiCalendar size={18} />
                </span>
                <FiArrowUpRight className="text-white/60" size={18} />
              </div>
              <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.22em] text-indigo-100/70">
                Your next live moment
              </p>
              <p className="mt-1 text-lg font-semibold">Starts right here</p>
              <div className="mt-4 flex items-center gap-2 text-xs text-indigo-100/70">
                <FiMusic size={14} />
                <span>Good music. Great company.</span>
              </div>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-indigo-100/50">
          Your seat at the good stuff.
        </p>
      </aside>

      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-12 xl:px-20">
        <header className="flex items-center justify-between lg:justify-end">
          <Link
            to="/login"
            className="inline-flex items-center gap-2 text-base font-semibold tracking-tight text-violet-900 lg:hidden"
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-violet-900 text-coral">
              <FiDisc size={19} />
            </span>
            encore
          </Link>
          <p className="text-sm text-slate-500">
            {switchText}{' '}
            <Link
              to={switchHref}
              className="font-semibold text-violet-800 decoration-2 underline-offset-4 hover:underline"
            >
              {switchLabel}
            </Link>
          </p>
        </header>

        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-[440px]">{children}</div>
        </div>

        <footer className="pb-1 text-center text-xs text-slate-400">
          By continuing, you agree to our Terms of Service and Privacy Policy.
        </footer>
      </section>
    </main>
  )
}

export default AuthLayout
