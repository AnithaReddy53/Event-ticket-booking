import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../context/AuthContext'
import SiteLayout from '../components/SiteLayout'
import { login, register } from '../services/authApi'
import LoginPage from './LoginPage'
import RegisterPage from './RegisterPage'

vi.mock('../services/authApi', () => ({
  login: vi.fn(),
  register: vi.fn(),
}))

const renderPage = (page) =>
  render(
    <MemoryRouter>
      <AuthProvider>
        {page}
        <CurrentPath />
      </AuthProvider>
    </MemoryRouter>,
  )

const renderLoginFlow = (initialPath = '/login') =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/events"
            element={<SiteLayout><main>Events</main></SiteLayout>}
          />
          <Route
            path="/admin"
            element={<SiteLayout><main>Admin</main></SiteLayout>}
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )

function CurrentPath() {
  const location = useLocation()
  return <output data-testid="current-path">{location.pathname}</output>
}

describe('authentication pages', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
  })

  it('submits registration details and confirms success', async () => {
    const user = userEvent.setup()
    register.mockResolvedValue({
      success: true,
      message: 'Registration successful',
    })
    renderPage(<RegisterPage />)

    await user.type(screen.getByLabelText(/name/i), 'Taylor Guest')
    await user.type(screen.getByLabelText(/email/i), 'taylor@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'safe-pass-123')
    await user.type(screen.getByLabelText(/confirm password/i), 'safe-pass-123')
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(register).toHaveBeenCalledWith({
      name: 'Taylor Guest',
      email: 'taylor@example.com',
      password: 'safe-pass-123',
    })
    expect(await screen.findByText(/registration successful/i)).toBeInTheDocument()
  })

  it('shows a useful error when login credentials are rejected', async () => {
    login.mockRejectedValue({
      response: { data: { message: 'Invalid email or password' } },
    })
    renderPage(<LoginPage />)

    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'taylor@example.com' },
    })
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'wrong-password' },
    })
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Invalid email or password',
      )
    })
  })

  it('stores the returned login session for the current browser tab', async () => {
    const user = userEvent.setup()
    login.mockResolvedValue({
      token: 'test-token',
      user: { id: 'user-1', name: 'Taylor Guest', email: 'taylor@example.com', role: 'customer' },
    })
    renderPage(<LoginPage />)

    await user.type(screen.getByLabelText(/email/i), 'taylor@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'safe-pass-123')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    await waitFor(() => {
      expect(sessionStorage.getItem('event-ticket-booking.session')).toContain(
        'test-token',
      )
    })
  })

  it('routes customers to Events after login', async () => {
    const user = userEvent.setup()
    login.mockResolvedValue({
      token: 'customer-test-token',
      user: {
        id: 'customer-1',
        name: 'Taylor Guest',
        email: 'taylor@example.com',
        role: 'customer',
      },
    })
    renderPage(<LoginPage />)

    await user.type(screen.getByLabelText(/email/i), 'taylor@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'safe-pass-123')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByTestId('current-path')).toHaveTextContent('/events')
  })

  it('routes admins to the admin dashboard after login', async () => {
    const user = userEvent.setup()
    login.mockResolvedValue({
      token: 'admin-test-token',
      user: {
        id: 'admin-1',
        name: 'Admin User',
        email: 'admin@example.com',
        role: 'admin',
      },
    })
    renderPage(<LoginPage />)

    await user.type(screen.getByLabelText(/email/i), 'admin@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'safe-pass-123')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByTestId('current-path')).toHaveTextContent('/admin')
  })

  it('greets the logged-in customer by name and restores it after refresh', async () => {
    const user = userEvent.setup()
    const greetingMatcher = (_, element) =>
      element?.tagName === 'H2' &&
      element.textContent.replace(/\s+/g, ' ').trim() === 'Welcome, Anitha! 👋'
    login.mockResolvedValue({
      token: 'customer-test-token',
      user: {
        id: 'customer-1',
        name: 'Anitha',
        email: 'anitha@example.com',
        role: 'customer',
      },
    })
    const view = renderLoginFlow()

    await user.type(screen.getByLabelText(/email/i), 'anitha@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'safe-pass-123')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    const welcomeSection = await screen.findByRole('region', {
      name: 'Customer welcome',
    })
    expect(within(welcomeSection).getByText(greetingMatcher)).toBeInTheDocument()
    expect(
      within(welcomeSection).getByText(
        'Discover events and manage your bookings.',
      ),
    ).toBeInTheDocument()
    expect(
      within(
        screen.getByRole('navigation', { name: 'Main navigation' }),
      ).queryByText(greetingMatcher),
    ).not.toBeInTheDocument()
    expect(screen.getAllByRole('region', { name: 'Customer welcome' })).toHaveLength(1)
    expect(
      JSON.parse(sessionStorage.getItem('event-ticket-booking.session')).user.name,
    ).toBe('Anitha')

    view.unmount()
    renderLoginFlow('/events')
    expect(
      within(
        screen.getByRole('region', { name: 'Customer welcome' }),
      ).getByText(greetingMatcher),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /sign out/i }))
    expect(
      screen.queryByRole('region', { name: 'Customer welcome' }),
    ).not.toBeInTheDocument()
    expect(sessionStorage.getItem('event-ticket-booking.session')).toBeNull()
  })

  it('does not display an admin name as a customer greeting', async () => {
    const user = userEvent.setup()
    login.mockResolvedValue({
      token: 'admin-test-token',
      user: {
        id: 'admin-1',
        name: 'Admin Person',
        email: 'admin@example.com',
        role: 'admin',
      },
    })
    renderLoginFlow()

    await user.type(screen.getByLabelText(/email/i), 'admin@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'safe-pass-123')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText('Admin')).toBeInTheDocument()
    expect(
      screen.queryByRole('region', { name: 'Customer welcome' }),
    ).not.toBeInTheDocument()
  })

  it('does not send registration when passwords do not match', async () => {
    const user = userEvent.setup()
    renderPage(<RegisterPage />)

    await user.type(screen.getByLabelText(/name/i), 'Taylor Guest')
    await user.type(screen.getByLabelText(/email/i), 'taylor@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'safe-pass-123')
    await user.type(screen.getByLabelText(/confirm password/i), 'other-pass-123')
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(register).not.toHaveBeenCalled()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Passwords do not match',
    )
  })
})
