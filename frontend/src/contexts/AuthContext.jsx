import { useEffect, useState } from 'react'
import { authService } from '../services/authService'
import { AuthContext } from './contextRegistry'

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => authService.getStoredSession())
  const [loading, setLoading] = useState(false)

  const user = session?.user || null
  const isAuthenticated = Boolean(session?.token)

  useEffect(() => {
    if (!session?.token) return
    let active = true
    authService
      .fetchMe()
      .then((freshUser) => {
        if (active && freshUser) {
          setSession((prev) => (prev ? { ...prev, user: freshUser } : prev))
        }
      })
      .catch((err) => {
        if (err?.status === 401 && active) {
          authService.logout()
          setSession(null)
        }
      })
    return () => {
      active = false
    }
  }, [session?.token])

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

  const loginWithGoogle = async (payload) => {
    setLoading(true)
    try {
      const data = await authService.loginWithGoogle(payload)
      setSession({ user: data.user, token: data.access_token })
      return data
    } finally {
      setLoading(false)
    }
  }

  const updateProfile = (nextUser) => {
    authService.persistUser(nextUser)
    setSession((prev) => (prev ? { ...prev, user: nextUser } : prev))
  }

  const logout = async () => {
    await authService.logout()
    setSession(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        loading,
        login,
        loginWithGoogle,
        register,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
