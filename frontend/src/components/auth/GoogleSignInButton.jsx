import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useAuth, useToast } from '../../hooks/useAppState'
import { authService } from '../../services/authService'
import { GoogleIcon } from './GoogleIcon'

let gsiLoadPromise = null

function loadGoogleIdentityScript() {
  if (typeof window === 'undefined') return Promise.resolve(false)
  if (window.google?.accounts?.id) return Promise.resolve(true)
  if (gsiLoadPromise) return gsiLoadPromise

  gsiLoadPromise = new Promise((resolve) => {
    const existing = document.getElementById('google-gsi-client')
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.google?.accounts?.id)))
      existing.addEventListener('error', () => resolve(false))
      return
    }
    const script = document.createElement('script')
    script.id = 'google-gsi-client'
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.onload = () => resolve(Boolean(window.google?.accounts?.id))
    script.onerror = () => resolve(false)
    document.head.appendChild(script)
  })
  return gsiLoadPromise
}

export function GoogleSignInButton({
  label = 'Continue with Google',
  className = 'login-google-btn',
  rememberMe = true,
  onSuccess,
  onError,
}) {
  const { loginWithGoogle, loading } = useAuth()
  const { addToast } = useToast()
  const [clientId, setClientId] = useState(
    () => (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim()
  )
  const [gsiReady, setGsiReady] = useState(false)
  const buttonHostRef = useRef(null)
  const callbackRef = useRef(null)

  useEffect(() => {
    callbackRef.current = async (response) => {
      if (!response?.credential) return
      try {
        const data = await loginWithGoogle({
          credential: response.credential,
          rememberMe,
        })
        addToast({
          title: 'Signed in with Google',
          description: `Workspace active for ${data.user.email}`,
          tone: 'success',
        })
        onSuccess?.(data)
      } catch (err) {
        const msg = err?.message || 'Google authentication failed.'
        onError?.(msg)
        addToast({ title: 'Google Sign-In failed', description: msg, tone: 'error' })
      }
    }
  }, [addToast, loginWithGoogle, onError, onSuccess, rememberMe])

  useEffect(() => {
    if (clientId) return
    let active = true
    authService
      .getAuthProviders()
      .then((res) => {
        if (active && res?.google_enabled && res?.google_client_id) {
          setClientId(res.google_client_id)
        }
      })
      .catch(() => {
        // Backend offline or providers check skipped
      })
    return () => {
      active = false
    }
  }, [clientId])

  useEffect(() => {
    if (!clientId) return
    let cancelled = false

    loadGoogleIdentityScript().then((loaded) => {
      if (cancelled || !loaded || !buttonHostRef.current || !window.google?.accounts?.id) return
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (resp) => callbackRef.current?.(resp),
      })
      buttonHostRef.current.innerHTML = ''
      window.google.accounts.id.renderButton(buttonHostRef.current, {
        theme: 'outline',
        size: 'large',
        width: buttonHostRef.current.offsetWidth || 340,
        text: label.toLowerCase().includes('sign up') ? 'signup_with' : 'continue_with',
      })
      setGsiReady(true)
    })

    return () => {
      cancelled = true
    }
  }, [clientId, label])

  if (clientId) {
    return (
      <div className="w-full">
        <div ref={buttonHostRef} className="w-full flex justify-center min-h-[42px]" />
        {!gsiReady && (
          <div className={`${className} opacity-70 pointer-events-none`}>
            <GoogleIcon />
            <span>{label}</span>
          </div>
        )}
      </div>
    )
  }

  return (
    <motion.button
      type="button"
      onClick={() =>
        addToast({
          title: 'Google OAuth Client ID required',
          description: 'Set GOOGLE_CLIENT_ID in backend/.env to enable live Google Sign-In.',
          tone: 'info',
        })
      }
      disabled={loading}
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.985 }}
      className={className}
    >
      <GoogleIcon />
      <span>{label}</span>
    </motion.button>
  )
}
