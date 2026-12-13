import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bookEvent, getEvent } from '../services/eventApi'
import EventDetailsPage from './EventDetailsPage'

vi.mock('../context/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'customer-1', name: 'Taylor Guest', role: 'customer' },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}))

vi.mock('../services/eventApi', () => ({
  bookEvent: vi.fn(),
  getEvent: vi.fn(),
}))

const renderDetailsPage = () =>
  render(
    <MemoryRouter initialEntries={['/events/event-1']}>
      <Routes>
        <Route path="/events/:id" element={<EventDetailsPage />} />
        <Route
          path="/bookings/confirmation"
          element={<h1>Booking confirmed</h1>}
        />
      </Routes>
    </MemoryRouter>,
  )

describe('event details page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useRealTimers()
    getEvent.mockResolvedValue({
      _id: 'event-1',
      eventName: 'Open Air Sessions',
      eventCode: 'OAS-1',
      venue: 'Riverside Park',
      category: 'Concert',
      eventDate: '2099-08-18T00:00:00.000Z',
      eventTime: '19:30',
      ticketPrice: 1200,
      availableSeats: 40,
      totalSeats: 100,
    })
    bookEvent.mockResolvedValue({
      _id: 'booking-1',
      tickets: 2,
      totalPrice: 2400,
      status: 'confirmed',
    })
  })

  it('submits only the ticket quantity and shows the booking confirmation', async () => {
    const user = userEvent.setup()
    renderDetailsPage()

    await screen.findByText('Open Air Sessions')
    await user.clear(screen.getByLabelText(/tickets/i))
    await user.type(screen.getByLabelText(/tickets/i), '2')
    expect(screen.getByText(/estimated total/i)).toHaveTextContent('₹2,400')
    await user.click(screen.getByRole('button', { name: /book tickets/i }))

    await waitFor(() => {
      expect(bookEvent).toHaveBeenCalledWith('event-1', 2)
    })
    expect(await screen.findByRole('heading', { name: /booking confirmed/i })).toBeInTheDocument()
  })

  it.each([
    ['started earlier today', '2099-08-18T14:00:01.000Z', true],
    ['starting now', '2099-08-18T14:00:00.000Z', true],
    ['starting later today', '2099-08-18T13:59:00.000Z', false],
  ])('updates booking availability for an event %s', async (_label, now, disabled) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(now))
    renderDetailsPage()

    const button = await screen.findByRole('button', { name: /book tickets/i })
    expect(button.disabled).toBe(disabled)
    expect(bookEvent).not.toHaveBeenCalled()
  })
})
