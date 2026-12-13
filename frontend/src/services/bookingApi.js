import apiClient from './apiClient'

export const getMyBookings = async () => {
  const { data } = await apiClient.get('/bookings/me')
  return data.bookings
}

export const getAdminBookings = async (params) => {
  const filters = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== ''),
  )
  const { data } = await apiClient.get('/admin/bookings', { params: filters })
  return data
}

export const getAdminDashboard = async () => {
  const { data } = await apiClient.get('/admin/dashboard')
  return data
}

export const cancelBooking = async (bookingId) => {
  const { data } = await apiClient.post(`/bookings/${bookingId}/cancel`)
  return data.booking
}
