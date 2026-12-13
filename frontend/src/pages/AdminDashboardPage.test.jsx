import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAdminDashboard } from '../services/bookingApi'
import AdminDashboardPage from './AdminDashboardPage'

vi.mock('../context/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'admin-1', name: 'Admin User', role: 'admin' },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}))

vi.mock('../services/bookingApi', () => ({
  getAdminDashboard: vi.fn(),
}))

const dashboardData = {
  statistics: {
    totalEvents: 12,
    totalBookings: 10,
    totalCustomers: 8,
    confirmedBookings: 7,
    cancelledBookings: 3,
    confirmedBookingRevenue: 5600,
  },
  latestBookings: [
    {
      _id: 'booking-1',
      user: { name: 'Jordan Customer', email: 'jordan@example.com' },
      event: {
        eventName: 'Summer Concert',
        eventCode: 'SUMMER-01',
        venue: 'City Arena',
        eventDate: '2030-07-14T00:00:00.000Z',
      },
      tickets: 2,
      totalPrice: 1600,
      bookingDate: '2030-01-02T12:00:00.000Z',
      status: 'confirmed',
    },
  ],
}

describe('admin dashboard page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getAdminDashboard.mockResolvedValue(dashboardData)
  })

  it('displays API statistics, latest bookings, and admin navigation links', async () => {
    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('12')).toBeInTheDocument()
    expect(screen.getByText('Total events')).toBeInTheDocument()
    expect(screen.getByText('Total bookings')).toBeInTheDocument()
    expect(screen.getByText('Registered customers')).toBeInTheDocument()
    expect(screen.getByText('7')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getByText(/5,600/)).toBeInTheDocument()
    expect(screen.getByText('Jordan Customer')).toBeInTheDocument()
    expect(screen.getByText('Summer Concert')).toBeInTheDocument()
    expect(
      screen
        .getAllByRole('link', { name: /manage events/i })
        .some((link) => link.getAttribute('href') === '/admin/events'),
    ).toBe(true)
    expect(
      screen
        .getAllByRole('link', { name: /manage bookings/i })
        .some((link) => link.getAttribute('href') === '/admin/bookings'),
    ).toBe(true)
    expect(getAdminDashboard).toHaveBeenCalledTimes(1)
  })

  it('shows an empty state when there are no recent bookings', async () => {
    getAdminDashboard.mockResolvedValue({
      statistics: dashboardData.statistics,
      latestBookings: [],
    })
    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText(/no recent bookings/i)).toBeInTheDocument()
  })

  it('shows a useful error when dashboard data cannot be loaded', async () => {
    getAdminDashboard.mockRejectedValue({
      response: { data: { message: 'Dashboard unavailable' } },
    })
    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Dashboard unavailable',
    )
  })
})
