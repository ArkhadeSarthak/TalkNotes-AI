import { useEffect, useState } from 'react'
import { ThemeContext } from './contextRegistry'

const SCHEME_KEY = 'color-scheme'
const DENSITY_KEY = 'talknotes-density'

function applyScheme(value) {
  const meta = document.querySelector('meta[name="color-scheme"]')
  if (meta) {
    meta.content = value
  }
}

export function ThemeProvider({ children }) {
  const [themeMode, setThemeModeState] = useState(() => {
    try {
      return localStorage.getItem(SCHEME_KEY) || 'dark'
    } catch {
      return 'dark'
    }
  })

  const [compactDensity, setCompactDensityState] = useState(() => {
    try {
      return localStorage.getItem(DENSITY_KEY) === 'compact'
    } catch {
      return false
    }
  })

  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  )

  useEffect(() => {
    applyScheme(themeMode)
    try {
      localStorage.setItem(SCHEME_KEY, themeMode)
    } catch {
      // Ignore storage errors
    }
  }, [themeMode])

  useEffect(() => {
    if (compactDensity) {
      document.documentElement.dataset.density = 'compact'
    } else {
      delete document.documentElement.dataset.density
    }
    try {
      localStorage.setItem(DENSITY_KEY, compactDensity ? 'compact' : 'comfortable')
    } catch {
      // Ignore storage errors
    }
  }, [compactDensity])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onMqChange = (e) => setSystemPrefersDark(e.matches)
    mq.addEventListener('change', onMqChange)

    const onStorage = (e) => {
      if (e.key === SCHEME_KEY) {
        setThemeModeState(e.newValue || 'dark')
      }
      if (e.key === DENSITY_KEY) {
        setCompactDensityState(e.newValue === 'compact')
      }
    }
    window.addEventListener('storage', onStorage)

    return () => {
      mq.removeEventListener('change', onMqChange)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const resolvedTheme = themeMode === 'light dark' ? (systemPrefersDark ? 'dark' : 'light') : themeMode

  const setThemeMode = (mode) => {
    setThemeModeState(mode)
  }

  const toggleLightDark = (nextTheme) => {
    if (nextTheme) {
      setThemeModeState(nextTheme)
      return
    }
    setThemeModeState(resolvedTheme === 'dark' ? 'light' : 'dark')
  }

  return (
    <ThemeContext.Provider
      value={{
        themeMode,
        resolvedTheme,
        systemPrefersDark,
        setThemeMode,
        toggleLightDark,
        compactDensity,
        setCompactDensity: setCompactDensityState,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}
