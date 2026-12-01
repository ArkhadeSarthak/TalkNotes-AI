import apiClient, { USE_MOCK_API } from './apiClient'
import { DEFAULT_USER } from './mockData'

const USER_STORAGE_KEY = 'talknotes_user'
const TOKEN_STORAGE_KEY = 'talknotes_access_token'

export const authService = {
  async login({ email, password, rememberMe = true }) {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.post('/api/auth/login', { email, password, remember_me: rememberMe })
      return data
    }
    await new Promise((r) => setTimeout(r, 450))
    const user = {
      ...DEFAULT_USER,
      email: email || DEFAULT_USER.email,
      name: email === DEFAULT_USER.email ? DEFAULT_USER.name : email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    }
    const token = 'demo-session-token-talknotes'
    if (rememberMe) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token)
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
    } else {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token)
      sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
    }
    return { user, access_token: token }
  },

  async loginWithSSO(provider) {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.post(`/api/auth/sso/${provider}`)
      return data
    }
    await new Promise((r) => setTimeout(r, 450))
    const token = `demo-sso-${provider}-token`
    localStorage.setItem(TOKEN_STORAGE_KEY, token)
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(DEFAULT_USER))
    return { user: DEFAULT_USER, access_token: token }
  },

  async register({ fullName, email, password }) {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.post('/api/auth/register', { full_name: fullName, email, password })
      return data
    }
    await new Promise((r) => setTimeout(r, 550))
    const initials = fullName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('') || 'TN'
    const user = {
      ...DEFAULT_USER,
      name: fullName,
      email,
      avatarInitials: initials,
    }
    const token = 'demo-register-token-talknotes'
    localStorage.setItem(TOKEN_STORAGE_KEY, token)
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
    return { user, access_token: token }
  },

  async requestPasswordReset(email) {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.post('/api/auth/forgot-password', { email })
      return data
    }
    await new Promise((r) => setTimeout(r, 450))
    return {
      ok: true,
      email,
      expiresInMinutes: 15,
      message: `Encrypted reset dispatch prepared for ${email}. Valid for 15 minutes.`,
    }
  },

  getStoredSession() {
    try {
      const rawUser = localStorage.getItem(USER_STORAGE_KEY) || sessionStorage.getItem(USER_STORAGE_KEY)
      const token = localStorage.getItem(TOKEN_STORAGE_KEY) || sessionStorage.getItem(TOKEN_STORAGE_KEY)
      if (!rawUser || !token) return null
      return { user: JSON.parse(rawUser), token }
    } catch {
      return null
    }
  },

  persistUser(user) {
    try {
      if (localStorage.getItem(TOKEN_STORAGE_KEY)) {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
      } else {
        sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
      }
    } catch {
      // Ignore storage errors
    }
  },

  logout() {
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY)
      localStorage.removeItem(USER_STORAGE_KEY)
      sessionStorage.removeItem(TOKEN_STORAGE_KEY)
      sessionStorage.removeItem(USER_STORAGE_KEY)
    } catch {
      // Ignore storage errors
    }
  },
}

