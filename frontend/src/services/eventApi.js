import apiClient from './apiClient'

export const listEvents = async (params) => {
  const { data } = await apiClient.get('/events', { params })
  return data
}

export const searchEvents = async (params) => {
  const { data } = await apiClient.get('/events/search', { params })
  return data
}

export const getEvent = async (eventId) => {
  const { data } = await apiClient.get(`/events/${eventId}`)
  return data.event
}

export const createEvent = async (details) => {
  const { data } = await apiClient.post('/events', details)
  return data.event
}

export const updateEvent = async (eventId, details) => {
  const { data } = await apiClient.put(`/events/${eventId}`, details)
  return data.event
}

export const deleteEvent = async (eventId) => {
  const { data } = await apiClient.delete(`/events/${eventId}`)
  return data
}

export const addEventSeats = async (eventId, seats) => {
  const { data } = await apiClient.post(`/events/${eventId}/add-seats`, { seats })
  return data.event
}

export const bookEvent = async (eventId, tickets) => {
  const { data } = await apiClient.post(`/events/${eventId}/book`, { tickets })
  return data.booking
}
