import { Link } from 'react-router-dom'

function NotFoundPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-6 text-center">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-coral">
          404
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink">
          This page isn’t on the setlist.
        </h1>
        <Link
          to="/login"
          className="mt-6 inline-flex rounded-xl bg-violet-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-800"
        >
          Back to sign in
        </Link>
      </div>
    </main>
  )
}

export default NotFoundPage
