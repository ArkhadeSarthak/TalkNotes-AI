import { useState } from 'react'
import { authService } from '../services/authService'
import { DEFAULT_USER } from '../services/mockData'
import { AuthContext } from './contextRegistry'

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => authService.getStoredSession())
  const [loading, setLoading] = useState(false)

  const user = session?.user || null
  const isAuthenticated = Boolean(session?.token)

  const login = async (credentials) => {
    setLoading(true)
    try {
      const data = await authService.login(credentials)
      setSession({ user: data.user, token: data.access_token })
      return data
    } finally {
      setLoading(false)
    }
  }

  const loginWithSSO = async (provider) => {
    setLoading(true)
    try {
      const data = await authService.loginWithSSO(provider)
      setSession({ user: data.user, token: data.access_token })
      return data
    } finally {
      setLoading(false)
    }
  }

  const register = async (payload) => {
    setLoading(true)
    try {
      const data = await authService.register(payload)
      setSession({ user: data.user, token: data.access_token })
      return data
    } finally {
      setLoading(false)
    }
  }

  const updateProfile = (patch) => {
    const baseUser = user || DEFAULT_USER
    const nextUser = { ...baseUser, ...patch }
    authService.persistUser(nextUser)
    setSession((prev) => (prev ? { ...prev, user: nextUser } : { user: nextUser, token: 'demo-session' }))
  }

  const logout = () => {
    authService.logout()
    setSession(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        loading,
        login,
        loginWithSSO,
        register,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
