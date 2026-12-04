import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Bell, CheckCircle2, Menu, Mic } from 'lucide-react'
import { SpeakerAvatar } from '../common/SpeakerAvatar'
import { StatusBadge } from '../common/StatusBadge'
import { useAuth } from '../../hooks/useAppState'

const ROUTE_TITLES = {
  '/': 'Dashboard',
  '/upload': 'Upload Recording',
  '/meetings': 'All Meetings',
  '/assistant': 'AI Assistant',
  '/settings': 'Settings',
}

const NOTIFICATIONS = [
  {
    id: 'n-1',
    title: 'Whisper v3 Turbo synthesis ready',
    desc: 'Q3 Product Roadmap & AI Agent Strategy reached 99.4% confidence.',
    time: '2m ago',
  },
  {
    id: 'n-2',
    title: 'Action item due today',
    desc: 'Send pricing deck to Acme Corp VP (Sarah L.)',
    time: '1h ago',
  },
  {
    id: 'n-3',
    title: 'Zero-Retention Enclave verified',
    desc: 'SOC2 Type II cryptographic sweep completed on 24 active meetings.',
    time: '3h ago',
  },
]

export function TopNavbar({ onOpenMobileMenu }) {
  const location = useLocation()
  const { user } = useAuth()
  const [notifOpen, setNotifOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(NOTIFICATIONS.length)

  const matchedKey =
    Object.keys(ROUTE_TITLES)
      .filter((k) => (k === '/' ? location.pathname === '/' : location.pathname.startsWith(k)))
      .sort((a, b) => b.length - a.length)[0] || '/'
  const pageTitle = location.pathname.startsWith('/meetings/')
    ? 'Meeting Workspace'
    : ROUTE_TITLES[matchedKey]

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-main)]/90 px-4 sm:px-6 backdrop-blur-md">
      {/* Left: Mobile Drawer Button + Single Page Heading */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>

        <span className="hidden sm:inline-block truncate text-sm font-semibold text-[var(--text-primary)]">
          {pageTitle}
        </span>
      </div>

      {/* Right: Sync Status + Bell + New Recording + Avatar */}
      <div className="flex items-center gap-2.5 sm:gap-3">
        <StatusBadge tone="green" dot className="hidden md:inline-flex">
          Sync: All systems normal
        </StatusBadge>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((o) => !o)
              setUnreadCount(0)
            }}
            aria-label="Notifications"
            aria-expanded={notifOpen}
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[var(--color-purple)]" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 shadow-2xl z-40">
              <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-subtle)]">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Workspace Telemetry
                </span>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="text-[11px] text-[var(--color-purple)] hover:underline"
                >
                  Close
                </button>
              </div>
              <div className="mt-2 space-y-2">
                {NOTIFICATIONS.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-green)] shrink-0" />
                        {n.title}
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)] shrink-0">{n.time}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{n.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <Link to="/upload" className="tn-btn-primary text-xs py-2 px-3">
          <Mic className="h-3.5 w-3.5" />
          <span className="hidden xs:inline">+ New Recording</span>
          <span className="xs:hidden">New</span>
        </Link>

        <Link to="/settings" title="Workspace Settings" className="shrink-0">
          <SpeakerAvatar
            initials={user?.avatarInitials || 'AM'}
            name={user?.name || 'Alex Morgan'}
            src={user?.avatarUrl}
            color="#9177FF"
            size="sm"
          />
        </Link>
      </div>
    </header>
  )
}
