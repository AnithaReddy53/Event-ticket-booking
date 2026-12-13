import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createEvent, listEvents } from '../services/eventApi'
import AdminEventsPage from './AdminEventsPage'

vi.mock('../context/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'admin-1', name: 'Admin User', role: 'admin' },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}))

vi.mock('../services/eventApi', () => ({
  addEventSeats: vi.fn(),
  createEvent: vi.fn(),
  deleteEvent: vi.fn(),
  listEvents: vi.fn(),
  updateEvent: vi.fn(),
}))

describe('admin event management', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listEvents.mockResolvedValue({ events: [], pagination: { totalEvents: 0 } })
    createEvent.mockResolvedValue({ _id: 'event-1' })
  })

  it('creates an event without sending system-managed available seats', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <AdminEventsPage />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText(/event code/i), 'GIG-101')
    await user.type(screen.getByLabelText(/event name/i), 'Open Air Sessions')
    await user.type(screen.getByLabelText(/venue/i), 'Riverside Park')
    await user.selectOptions(screen.getByLabelText(/category/i), 'Concert')
    fireEvent.change(screen.getByLabelText(/event date/i), {
      target: { value: '2099-08-18' },
    })
    await user.type(screen.getByLabelText(/event time/i), '19:30')
    await user.type(screen.getByLabelText(/ticket price/i), '1200')
    await user.type(screen.getByLabelText(/total seats/i), '100')
    await user.click(screen.getByRole('button', { name: /create event/i }))

    await waitFor(() => {
      expect(createEvent).toHaveBeenCalledWith({
        eventCode: 'GIG-101',
        eventName: 'Open Air Sessions',
        venue: 'Riverside Park',
        category: 'Concert',
        eventDate: '2099-08-18',
        eventTime: '19:30',
        ticketPrice: 1200,
        totalSeats: 100,
      })
    })
  })

  it('does not submit a new event whose start time has passed', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <AdminEventsPage />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText(/event code/i), 'PAST-101')
    await user.type(screen.getByLabelText(/event name/i), 'Past Event')
    await user.type(screen.getByLabelText(/venue/i), 'Riverside Park')
    await user.selectOptions(screen.getByLabelText(/category/i), 'Concert')
    fireEvent.change(screen.getByLabelText(/event date/i), {
      target: { value: '2000-01-01' },
    })
    await user.type(screen.getByLabelText(/event time/i), '10:00')
    await user.type(screen.getByLabelText(/ticket price/i), '1200')
    await user.type(screen.getByLabelText(/total seats/i), '100')
    fireEvent.submit(screen.getByRole('button', { name: /create event/i }).closest('form'))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/future/i)
    })
    expect(createEvent).not.toHaveBeenCalled()
  })
})
