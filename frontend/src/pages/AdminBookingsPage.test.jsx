import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAdminBookings } from '../services/bookingApi'
import AdminBookingsPage from './AdminBookingsPage'

vi.mock('../context/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'admin-1', name: 'Admin User', role: 'admin' },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}))

vi.mock('../services/bookingApi', () => ({
  getAdminBookings: vi.fn(),
}))

const booking = {
  _id: 'booking-1',
  user: { name: 'Jordan Customer', email: 'jordan@example.com' },
  event: {
    eventName: 'Summer Concert',
    eventCode: 'SUMMER-01',
    venue: 'City Arena',
    eventDate: '2030-07-14T00:00:00.000Z',
  },
  tickets: 2,
  ticketPriceAtBooking: 800,
  totalPrice: 1600,
  bookingDate: '2030-01-02T12:00:00.000Z',
  status: 'confirmed',
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <AdminBookingsPage />
    </MemoryRouter>,
  )

describe('admin bookings page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getAdminBookings.mockResolvedValue({
      bookings: [booking],
      pagination: {
        page: 1,
        limit: 10,
        totalBookings: 1,
        totalPages: 1,
      },
    })
  })

  it('displays the customer, event, ticket, price, date, and status', async () => {
    renderPage()

    expect(await screen.findByText('Jordan Customer')).toBeInTheDocument()
    expect(screen.getByText('jordan@example.com')).toBeInTheDocument()
    expect(screen.getByText('Summer Concert')).toBeInTheDocument()
    expect(screen.getByText(/SUMMER-01/)).toBeInTheDocument()
    expect(screen.getByText('2')).toBeInTheDocument()
    expect(screen.getByText(/1,600/)).toBeInTheDocument()
    expect(screen.getByText('confirmed')).toBeInTheDocument()
    expect(getAdminBookings).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
      search: '',
      status: '',
    })
  })

  it('submits customer search and status filters', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(await screen.findByLabelText(/search customer/i), 'Jordan')
    await user.selectOptions(screen.getByLabelText(/status/i), 'cancelled')
    await user.click(screen.getByRole('button', { name: /apply filters/i }))

    await waitFor(() => {
      expect(getAdminBookings).toHaveBeenLastCalledWith({
        page: 1,
        limit: 10,
        search: 'Jordan',
        status: 'cancelled',
      })
    })
  })

  it('shows an empty state when no bookings are returned', async () => {
    getAdminBookings.mockResolvedValue({
      bookings: [],
      pagination: { page: 1, limit: 10, totalBookings: 0, totalPages: 0 },
    })
    renderPage()

    expect(await screen.findByText(/no bookings found/i)).toBeInTheDocument()
  })

  it('shows a useful error when bookings cannot be loaded', async () => {
    getAdminBookings.mockRejectedValue({
      response: { data: { message: 'Unable to load bookings' } },
    })
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load bookings',
    )
  })
})
