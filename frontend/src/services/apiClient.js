import axios from 'axios'

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use((config) => {
  const storedSession = sessionStorage.getItem('event-ticket-booking.session')

  if (storedSession) {
    const { token } = JSON.parse(storedSession)
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
  }

  return config
})

export default apiClient
