import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuth } from '../context/useAuth'
import ProtectedRoute from './ProtectedRoute'

vi.mock('../context/useAuth', () => ({
  useAuth: vi.fn(),
}))

describe('ProtectedRoute role redirects', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('redirects customers without admin access to Events', () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      user: { role: 'customer' },
    })

    render(
      <MemoryRouter initialEntries={['/admin/events']}>
        <Routes>
          <Route
            path="/admin/events"
            element={
              <ProtectedRoute roles={['admin']}>
                <p>Admin events</p>
              </ProtectedRoute>
            }
          />
          <Route path="/events" element={<p>Events page</p>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('Events page')).toBeInTheDocument()
  })

  it('redirects admins without customer access to the Admin Dashboard', () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      user: { role: 'admin' },
    })

    render(
      <MemoryRouter initialEntries={['/bookings']}>
        <Routes>
          <Route
            path="/bookings"
            element={
              <ProtectedRoute roles={['customer']}>
                <p>My bookings</p>
              </ProtectedRoute>
            }
          />
          <Route path="/admin" element={<p>Admin Dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('Admin Dashboard')).toBeInTheDocument()
  })
})
