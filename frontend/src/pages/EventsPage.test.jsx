import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listEvents, searchEvents } from '../services/eventApi'
import EventsPage from './EventsPage'

vi.mock('../context/useAuth', () => ({
  useAuth: () => ({ user: null, isAuthenticated: false, logout: vi.fn() }),
}))

vi.mock('../services/eventApi', () => ({
  listEvents: vi.fn(),
  searchEvents: vi.fn(),
}))

const renderEventsPage = () =>
  render(
    <MemoryRouter>
      <EventsPage />
    </MemoryRouter>,
  )

describe('event browsing page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listEvents.mockResolvedValue({
      events: [
        {
          _id: 'event-1',
          eventName: 'Open Air Sessions',
          venue: 'Riverside Park',
          category: 'Concert',
          eventDate: '2099-08-18T00:00:00.000Z',
          eventTime: '19:30',
          ticketPrice: 1200,
          availableSeats: 40,
        },
      ],
      pagination: { page: 1, limit: 12, totalEvents: 1, totalPages: 1 },
    })
    searchEvents.mockResolvedValue({ events: [], pagination: { totalEvents: 0 } })
  })

  it('loads upcoming events and shows useful event details', async () => {
    renderEventsPage()

    expect(await screen.findByText('Open Air Sessions')).toBeInTheDocument()
    expect(screen.getByText('Riverside Park')).toBeInTheDocument()
    expect(screen.getByText(/1,200/)).toBeInTheDocument()
    expect(listEvents).toHaveBeenCalledWith({ page: 1, limit: 12 })
  })

  it('refreshes the current event list when the page regains focus', async () => {
    const newEvent = {
      _id: 'event-2',
      eventName: 'Newly Created Event',
      venue: 'City Hall',
      category: 'Conference',
      eventDate: '2099-09-10T00:00:00.000Z',
      eventTime: '18:00',
      ticketPrice: 500,
      availableSeats: 30,
    }
    listEvents
      .mockResolvedValueOnce({ events: [], pagination: { totalEvents: 0 } })
      .mockResolvedValueOnce({
        events: [newEvent],
        pagination: { page: 1, limit: 12, totalEvents: 1, totalPages: 1 },
      })
    renderEventsPage()

    expect(await screen.findByText(/no events match/i)).toBeInTheDocument()
    fireEvent(window, new Event('focus'))

    expect(await screen.findByText('Newly Created Event')).toBeInTheDocument()
    expect(listEvents).toHaveBeenCalledTimes(2)
  })

  it('submits event search filters to the search endpoint', async () => {
    const user = userEvent.setup()
    renderEventsPage()

    await user.type(await screen.findByLabelText(/event name/i), 'Jazz')
    await user.click(screen.getByRole('button', { name: /search events/i }))

    await waitFor(() => {
      expect(searchEvents).toHaveBeenCalledWith(
        expect.objectContaining({ eventName: 'Jazz', page: 1, limit: 12 }),
      )
    })
    expect(await screen.findByText(/no events match/i)).toBeInTheDocument()
  })
})
