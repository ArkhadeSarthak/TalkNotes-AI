import axios from 'axios'

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1'

export const TOKEN_STORAGE_KEY = 'talknotes_access_token'
export const REFRESH_STORAGE_KEY = 'talknotes_refresh_token'
export const USER_STORAGE_KEY = 'talknotes_user'

export function getStoredToken(key) {
  try {
    return localStorage.getItem(key) || sessionStorage.getItem(key)
  } catch {
    return null
  }
}

export function clearStoredAuth() {
  try {
    for (const k of [TOKEN_STORAGE_KEY, REFRESH_STORAGE_KEY, USER_STORAGE_KEY]) {
      localStorage.removeItem(k)
      sessionStorage.removeItem(k)
    }
  } catch {
    // Ignore storage errors
  }
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
  headers: {
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use(
  (config) => {
    if (config.data instanceof FormData && config.headers) {
      delete config.headers['Content-Type']
    }
    const token = getStoredToken(TOKEN_STORAGE_KEY)
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

let refreshPromise = null

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    const status = error?.response?.status ?? 0

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/login') &&
      !originalRequest.url?.includes('/auth/register') &&
      !originalRequest.url?.includes('/auth/refresh')
    ) {
      const refreshToken = getStoredToken(REFRESH_STORAGE_KEY)
      if (refreshToken) {
        originalRequest._retry = true
        try {
          if (!refreshPromise) {
            refreshPromise = axios
              .post(`${API_BASE_URL}/auth/refresh`, { refresh_token: refreshToken })
              .finally(() => {
                refreshPromise = null
              })
          }
          const { data } = await refreshPromise
          const storage = localStorage.getItem(REFRESH_STORAGE_KEY)
            ? localStorage
            : sessionStorage
          storage.setItem(TOKEN_STORAGE_KEY, data.access_token)
          storage.setItem(REFRESH_STORAGE_KEY, data.refresh_token)
          originalRequest.headers.Authorization = `Bearer ${data.access_token}`
          return apiClient(originalRequest)
        } catch {
          clearStoredAuth()
        }
      }
    }

    const message =
      error?.response?.data?.detail ||
      error?.response?.data?.message ||
      error?.message ||
      'Unable to reach TalkNotes AI backend server.'
    return Promise.reject({
      status,
      message,
      raw: error,
    })
  }
)

export default apiClient
