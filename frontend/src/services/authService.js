import apiClient, {
  REFRESH_STORAGE_KEY,
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
  clearStoredAuth,
  getStoredToken,
} from './apiClient'

export function normalizeUser(apiUser) {
  if (!apiUser) return null
  const name = apiUser.full_name || apiUser.name || 'User'
  const initials =
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('') || 'TN'
  const role = apiUser.job_role || apiUser.role || 'Product Lead'
  return {
    id: apiUser.id,
    name,
    email: apiUser.email,
    role,
    shortRole: role.split('&')[0].trim(),
    tier: apiUser.tier || 'Pro Tier',
    avatarInitials: initials,
    avatarUrl: apiUser.avatar_url || apiUser.preferences?.avatarUrl || null,
    preferences: apiUser.preferences || {},
    storageUsedHrs: 0,
    storageLimitHrs: 100,
  }
}

function storeSession({ user, access_token, refresh_token }, rememberMe = true) {
  const storage = rememberMe ? localStorage : sessionStorage
  const other = rememberMe ? sessionStorage : localStorage
  try {
    for (const k of [TOKEN_STORAGE_KEY, REFRESH_STORAGE_KEY, USER_STORAGE_KEY]) {
      other.removeItem(k)
    }
    storage.setItem(TOKEN_STORAGE_KEY, access_token)
    if (refresh_token) storage.setItem(REFRESH_STORAGE_KEY, refresh_token)
    storage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
  } catch {
    // Ignore storage errors
  }
}

export const authService = {
  async login({ email, password, rememberMe = true }) {
    const { data } = await apiClient.post('/auth/login', {
      email,
      password,
      remember_me: rememberMe,
    })
    const user = normalizeUser(data.user)
    storeSession(
      { user, access_token: data.access_token, refresh_token: data.refresh_token },
      rememberMe
    )
    return { user, access_token: data.access_token }
  },

  async register({ fullName, email, password, jobRole = 'Product Lead' }) {
    const { data } = await apiClient.post('/auth/register', {
      full_name: fullName,
      email,
      password,
      job_role: jobRole,
    })
    const user = normalizeUser(data.user)
    storeSession(
      { user, access_token: data.access_token, refresh_token: data.refresh_token },
      true
    )
    return { user, access_token: data.access_token }
  },

  async getAuthProviders() {
    const { data } = await apiClient.get('/auth/providers')
    return data
  },

  async loginWithGoogle({ credential, rememberMe = true }) {
    const { data } = await apiClient.post('/auth/google', {
      credential,
      remember_me: rememberMe,
    })
    const user = normalizeUser(data.user)
    storeSession(
      { user, access_token: data.access_token, refresh_token: data.refresh_token },
      rememberMe
    )
    return { user, access_token: data.access_token }
  },

  async fetchMe() {
    const { data } = await apiClient.get('/auth/me')
    const user = normalizeUser(data)
    this.persistUser(user)
    return user
  },

  async fetchStats() {
    const { data } = await apiClient.get('/users/me/stats')
    return data
  },

  async requestPasswordReset(email) {
    const { data } = await apiClient.post('/auth/forgot-password', { email })
    return data
  },

  async resetPassword(token, newPassword) {
    const { data } = await apiClient.post('/auth/reset-password', {
      token,
      new_password: newPassword,
    })
    return data
  },

  async changePassword(currentPassword, newPassword) {
    const { data } = await apiClient.put('/auth/change-password', {
      current_password: currentPassword,
      new_password: newPassword,
    })
    return data
  },

  getStoredSession() {
    try {
      const rawUser = localStorage.getItem(USER_STORAGE_KEY) || sessionStorage.getItem(USER_STORAGE_KEY)
      const token = getStoredToken(TOKEN_STORAGE_KEY)
      if (!rawUser || !token) return null
      return { user: JSON.parse(rawUser), token }
    } catch {
      return null
    }
  },

  persistUser(user) {
    try {
      const storage = localStorage.getItem(TOKEN_STORAGE_KEY) ? localStorage : sessionStorage
      storage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
    } catch {
      // Ignore storage errors
    }
  },

  async logout() {
    const refreshToken = getStoredToken(REFRESH_STORAGE_KEY)
    try {
      if (getStoredToken(TOKEN_STORAGE_KEY)) {
        await apiClient.post('/auth/logout', { refresh_token: refreshToken })
      }
    } catch {
      // Best-effort server revocation
    } finally {
      clearStoredAuth()
    }
  },
}
