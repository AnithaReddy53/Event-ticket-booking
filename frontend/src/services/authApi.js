import apiClient from './apiClient'

export const register = async (details) => {
  const { data } = await apiClient.post('/auth/register', details)
  return data
}

export const login = async (credentials) => {
  const { data } = await apiClient.post('/auth/login', credentials)
  return data
}
