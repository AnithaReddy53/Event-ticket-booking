import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cancelBooking, getMyBookings } from '../services/bookingApi'
import BookingsPage from './BookingsPage'

vi.mock('../context/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'customer-1', name: 'Taylor Guest', role: 'customer' },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}))

vi.mock('../services/bookingApi', () => ({
  cancelBooking: vi.fn(),
  getMyBookings: vi.fn(),
}))

const confirmedBooking = {
  _id: 'booking-1',
  tickets: 2,
  ticketPriceAtBooking: 1200,
  totalPrice: 2400,
  bookingDate: '2099-01-01T10:00:00.000Z',
  status: 'confirmed',
  event: {
    _id: 'event-1',
    eventName: 'Open Air Sessions',
    venue: 'Riverside Park',
    eventDate: '2099-08-18T00:00:00.000Z',
    eventTime: '19:30',
  },
}

describe('customer bookings page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useRealTimers()
    getMyBookings.mockResolvedValue([confirmedBooking])
    cancelBooking.mockResolvedValue({ ...confirmedBooking, status: 'cancelled' })
  })

  it('lets a customer confirm cancellation of their booking', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <BookingsPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Open Air Sessions')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /cancel booking/i }))
    await user.click(screen.getByRole('button', { name: /confirm cancellation/i }))

    expect(cancelBooking).toHaveBeenCalledWith('booking-1')
    expect(await screen.findByText(/cancelled/i)).toBeInTheDocument()
  })

  it.each([
    ['before', '2099-08-18T13:59:59.999Z', true],
    ['at', '2099-08-18T14:00:00.000Z', false],
    ['after', '2099-08-18T14:00:00.001Z', false],
  ])('offers cancellation %s the event start', async (_label, now, canCancel) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(now))
    render(
      <MemoryRouter>
        <BookingsPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Open Air Sessions')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /cancel booking/i }) !== null,
    ).toBe(canCancel)
  })

  it('removes cancellation when the event starts while the page is open', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2099-08-18T13:59:59.000Z'))
    render(
      <MemoryRouter>
        <BookingsPage />
      </MemoryRouter>,
    )

    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.getByRole('button', { name: /cancel booking/i })).toBeInTheDocument()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument()
    expect(cancelBooking).not.toHaveBeenCalled()
  })
})
