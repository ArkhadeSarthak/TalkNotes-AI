import axios from 'axios'

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
export const USE_MOCK_API = import.meta.env.VITE_USE_MOCK_API !== 'false'
export const USE_BACKEND_CHAT = import.meta.env.VITE_USE_BACKEND_CHAT !== 'false'

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use(
  (config) => {
    if (config.data instanceof FormData && config.headers) {
      delete config.headers['Content-Type']
    }
    try {
      const token = localStorage.getItem('talknotes_access_token')
      if (token) {
        config.headers.Authorization = `Bearer ${token}`
      }
    } catch {
      // Ignore storage access restrictions
    }
    return config
  },
  (error) => Promise.reject(error)
)

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error?.response?.data?.detail ||
      error?.response?.data?.message ||
      error?.message ||
      'An unexpected network error occurred.'
    return Promise.reject({
      status: error?.response?.status ?? 0,
      message,
      raw: error,
    })
  }
)

export default apiClient

