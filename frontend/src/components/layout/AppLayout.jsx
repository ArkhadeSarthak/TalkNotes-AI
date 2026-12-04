import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { AppSidebar } from './AppSidebar'
import { TopNavbar } from './TopNavbar'

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (window.location.pathname !== '/') {
          navigate('/?focusSearch=1')
        } else {
          document.getElementById('dashboard-global-search')?.focus()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [navigate])

  const isFixedViewportPage = location.pathname.startsWith('/assistant')

  return (
    <div
      className={`bg-[var(--bg-main)] text-[var(--text-primary)] flex ${
        isFixedViewportPage ? 'min-h-dvh lg:h-dvh lg:overflow-hidden' : 'min-h-dvh'
      }`}
    >
      <AppSidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div
        className={`flex min-w-0 min-h-0 flex-1 flex-col transition-[padding] duration-200 ${
          collapsed ? 'lg:pl-[76px]' : 'lg:pl-64'
        }`}
      >
        <TopNavbar onOpenMobileMenu={() => setMobileOpen(true)} />

        <main
          className={`flex flex-1 flex-col min-h-0 px-4 py-5 sm:px-6 lg:px-7 max-w-[1600px] w-full mx-auto ${
            isFixedViewportPage ? 'lg:overflow-hidden' : ''
          }`}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className={`flex flex-1 flex-col min-h-0 ${
                isFixedViewportPage ? 'lg:overflow-hidden' : ''
              }`}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  )
}

