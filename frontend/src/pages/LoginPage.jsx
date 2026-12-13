import { useState } from 'react'
import { FiArrowRight, FiMail } from 'react-icons/fi'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import PasswordInput from '../components/PasswordInput'
import { useAuth } from '../context/useAuth'

const getErrorMessage = (error) =>
  error.response?.data?.message || error.message || 'Unable to sign in. Please try again.'

function LoginPage() {
  const { login } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setErrorMessage('')
    setIsSubmitting(true)

    try {
      const result = await login({ email, password })
      const destination =
        result.user.role === 'admin'
          ? location.state?.from?.pathname || '/admin'
          : '/events'
      navigate(destination, { replace: true })
    } catch (error) {
      setErrorMessage(getErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout
      switchHref="/register"
      switchLabel="Create an account"
      switchText="New to encore?"
    >
      <div className="mb-8">
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-coral">
          Welcome back
        </p>
        <h1 className="text-3xl font-semibold tracking-[-0.04em] text-ink sm:text-[2.1rem]">
          Sign in to encore
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-500">
          Pick up where the good times left off.
        </p>
      </div>

      {location.state?.registered && (
        <p
          role="status"
          className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          Account created. Sign in to continue.
        </p>
      )}
      {errorMessage && (
        <p
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </p>
      )}

      <form className="space-y-5" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="login-email" className="mb-2 block text-sm font-medium text-slate-700">
            Email address
          </label>
          <div className="relative">
            <FiMail
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
              size={17}
            />
            <input
              id="login-email"
              type="email"
              name="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
              className="w-full rounded-xl border border-slate-200 bg-white py-3.5 pl-11 pr-4 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-violet-700 focus:ring-4 focus:ring-violet-700/10"
            />
          </div>
        </div>

        <PasswordInput
          id="login-password"
          label="Password"
          name="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="group flex w-full items-center justify-center gap-2 rounded-xl bg-violet-900 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-900/15 transition hover:bg-violet-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Signing in…' : 'Sign in'}
          {!isSubmitting && (
            <FiArrowRight
              size={17}
              className="transition-transform group-hover:translate-x-1"
            />
          )}
        </button>
      </form>

      <p className="mt-7 text-center text-sm text-slate-500">
        Don’t have an account?{' '}
        <Link
          to="/register"
          className="font-semibold text-violet-800 decoration-2 underline-offset-4 hover:underline"
        >
          Sign up
        </Link>
      </p>
    </AuthLayout>
  )
}

export default LoginPage
