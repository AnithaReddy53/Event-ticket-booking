import { useMemo, useState } from 'react'
import { login as requestLogin, register as requestRegister } from '../services/authApi'
import AuthContext from './contextValue'

const readStoredSession = () => {
  const storedSession = sessionStorage.getItem('event-ticket-booking.session')
  if (!storedSession) return null

  try {
    const session = JSON.parse(storedSession)
    if (session?.token && session?.user?.id) return session
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
  }

  sessionStorage.removeItem('event-ticket-booking.session')
  return null
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(readStoredSession)

  const login = async (credentials) => {
    const result = await requestLogin(credentials)
    if (!result?.token || !result?.user?.id) {
      throw new Error('The server returned an invalid login response')
    }

    const nextSession = { token: result.token, user: result.user }
    sessionStorage.setItem(
      'event-ticket-booking.session',
      JSON.stringify(nextSession),
    )
    setSession(nextSession)
    return result
  }

  const register = async (details) => requestRegister(details)

  const logout = () => {
    sessionStorage.removeItem('event-ticket-booking.session')
    setSession(null)
  }

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: Boolean(session?.token),
      login,
      register,
      logout,
    }),
    [session],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
