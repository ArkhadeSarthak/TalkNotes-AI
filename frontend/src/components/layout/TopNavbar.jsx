import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Bell, CheckCircle2, ChevronRight, Menu, Mic, Sparkles } from 'lucide-react'
import { SpeakerAvatar } from '../common/SpeakerAvatar'
import { StatusBadge } from '../common/StatusBadge'
import { useAuth } from '../../hooks/useAppState'

const ROUTE_BREADCRUMBS = {
  '/': ['Workspace', 'Recordings', 'Weekly Product Strategy'],
  '/upload': ['Workspace', 'Recordings', 'Upload Recording'],
  '/meetings': ['Workspace', 'Meetings', 'Q3 Product Roadmap'],
  '/assistant': ['Workspace', 'Intelligence', 'TalkNotes AI Assistant'],
  '/search': ['Workspace', 'Knowledge Graph', 'Semantic Search'],
  '/voice': ['Workspace', 'Voice Enclave', 'Voice Intelligence Session'],
  '/settings': ['Workspace', 'Configuration', 'Settings & Workspace Control'],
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
  const navigate = useNavigate()
  const { user } = useAuth()
  const [notifOpen, setNotifOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(NOTIFICATIONS.length)

  const matchedKey =
    Object.keys(ROUTE_BREADCRUMBS)
      .filter((k) => (k === '/' ? location.pathname === '/' : location.pathname.startsWith(k)))
      .sort((a, b) => b.length - a.length)[0] || '/'
  const crumbs = ROUTE_BREADCRUMBS[matchedKey]

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-main)]/90 px-4 sm:px-6 backdrop-blur-md">
      {/* Left: Mobile Drawer Button + Breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>

        <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs min-w-0">
          {crumbs.map((crumb, index) => (
            <span key={crumb} className="flex items-center gap-1.5 min-w-0">
              {index > 0 && <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />}
              <span
                className={`truncate ${
                  index === crumbs.length - 1
                    ? 'font-medium text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {crumb}
              </span>
            </span>
          ))}
        </nav>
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

        <button
          type="button"
          onClick={() => navigate('/voice')}
          className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
        >
          <Sparkles className="h-3.5 w-3.5 text-[var(--color-purple)]" />
          <span>Voice AI</span>
        </button>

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
