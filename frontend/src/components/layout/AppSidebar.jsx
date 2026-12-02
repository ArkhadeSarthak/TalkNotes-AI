import { useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  AudioWaveform,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Cloud,
  LayoutGrid,
  LogOut,
  MessageSquareText,
  Mic,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react'
import { BrandLogo } from '../common/BrandLogo'
import { SpeakerAvatar } from '../common/SpeakerAvatar'
import { useAuth, useMeetings, useTheme, useToast } from '../../hooks/useAppState'

export function AppSidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }) {
  const { user, logout } = useAuth()
  const { resolvedTheme, toggleLightDark } = useTheme()
  const { meetings } = useMeetings()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)

  const navItems = [
    { to: '/', label: 'Overview', icon: LayoutGrid, exact: true },
    { to: '/meetings', label: 'All Meetings', icon: MessageSquareText, badge: String(meetings.length || 24) },
    { to: '/assistant', label: 'AI Assistant', icon: Sparkles, statusDot: 'Active' },
    { to: '/voice', label: 'Voice Session', icon: AudioWaveform },
    { to: '/search', label: 'Search', icon: Search, shortcut: '⌘K' },
    { to: '/settings', label: 'Settings', icon: Settings },
  ]

  const storagePct = user?.storageLimitHrs
    ? Math.min(100, Number(((user.storageUsedHrs / user.storageLimitHrs) * 100).toFixed(1)))
    : 42.8

  const handleLogout = async () => {
    await logout()
    addToast({ title: 'Signed out', description: 'Your session has been closed securely.', tone: 'info' })
    navigate('/login')
  }

  const sidebarContent = (isMobileDrawer = false) => {
    const isCompact = !isMobileDrawer && collapsed

    return (
      <div className="flex h-full flex-col justify-between bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] select-none">
        {/* Top Section */}
        <div className="p-3.5 space-y-4">
          <div className="flex items-center justify-between gap-2 px-1">
            <NavLink to="/" onClick={onCloseMobile} className="min-w-0">
              <BrandLogo compact={isCompact} />
            </NavLink>

            {isMobileDrawer ? (
              <button
                type="button"
                onClick={onCloseMobile}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="hidden lg:flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>

          {/* Primary Upload Recording CTA */}
          <NavLink
            to="/upload"
            onClick={onCloseMobile}
            className={({ isActive }) =>
              `flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all ${
                isActive
                  ? 'bg-gradient-to-r from-[#8b70ff] to-[#6f52f4] text-white border-transparent shadow-[0_4px_18px_rgba(145,119,255,0.35)]'
                  : 'bg-[var(--bg-card)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-card-hover)]'
              } ${isCompact ? 'justify-center px-0' : ''}`
            }
            title="Upload Recording"
          >
            <span className="flex items-center gap-2.5">
              <Mic className="h-4 w-4 shrink-0" />
              {!isCompact && <span>Upload Recording</span>}
            </span>
            {!isCompact && (
              location.pathname === '/upload' ? (
                <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold">New</span>
              ) : (
                <Plus className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              )
            )}
          </NavLink>

          {/* Navigation Links */}
          <nav aria-label="Primary Workspace Navigation" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = item.exact
                ? location.pathname === '/'
                : location.pathname.startsWith(item.to)

              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onCloseMobile}
                  title={item.label}
                  className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-[#9177FF] to-[#7457F5] text-white shadow-[0_4px_16px_rgba(145,119,255,0.28)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] hover:text-[var(--text-primary)]'
                  } ${isCompact ? 'justify-center px-0' : ''}`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    {!isCompact && <span className="truncate">{item.label}</span>}
                  </span>

                  {!isCompact && item.badge && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--bg-card-secondary)] text-[var(--text-muted)] border border-[var(--border-subtle)]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}

                  {!isCompact && item.statusDot && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                        isActive
                          ? 'bg-white/15 text-white border-white/25'
                          : 'bg-[var(--color-green-muted)] text-[var(--color-green)] border-[var(--color-green-border)]'
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-green)]" />
                      {item.statusDot}
                    </span>
                  )}

                  {!isCompact && item.shortcut && (
                    <kbd
                      className={`rounded border px-1.5 py-0.5 tn-font-mono text-[10px] ${
                        isActive
                          ? 'border-white/30 bg-white/15 text-white'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-muted)]'
                      }`}
                    >
                      {item.shortcut}
                    </kbd>
                  )}
                </NavLink>
              )
            })}
          </nav>
        </div>

        {/* Bottom Storage, Theme & Profile */}
        <div className="p-3.5 space-y-3 border-t border-[var(--border-subtle)]">
          {!isCompact && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--text-secondary)] font-medium">Cloud Storage</span>
                <span className="tn-font-mono font-semibold text-[var(--text-primary)]">
                  {storagePct}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-card)]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#9177FF] to-[#77C8FF]"
                  style={{ width: `${storagePct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                <span>
                  {user?.storageUsedHrs ?? 42.8} hrs / {user?.storageLimitHrs ?? 100} hrs used
                </span>
                <Cloud className="h-3.5 w-3.5 text-[var(--color-green)]" />
              </div>
            </div>
          )}

          {!isCompact && (
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Interface Theme</span>
              <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-0.5">
                <button
                  type="button"
                  onClick={() => toggleLightDark('light')}
                  aria-label="Switch to Pure Light theme"
                  aria-pressed={resolvedTheme === 'light'}
                  className={`flex h-6 w-7 items-center justify-center rounded-md transition-colors ${
                    resolvedTheme === 'light'
                      ? 'bg-[var(--color-purple)] text-white'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleLightDark('dark')}
                  aria-label="Switch to Midnight Navy theme"
                  aria-pressed={resolvedTheme === 'dark'}
                  className={`flex h-6 w-7 items-center justify-center rounded-md transition-colors ${
                    resolvedTheme === 'dark'
                      ? 'bg-[var(--color-purple)] text-white'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Profile Footer */}
          <div className="relative">
            {accountMenuOpen && !isCompact && (
              <div className="absolute bottom-full left-0 right-0 mb-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1.5 shadow-2xl z-30">
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false)
                    navigate('/settings')
                    onCloseMobile?.()
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] hover:text-[var(--text-primary)]"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>Workspace Settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false)
                    navigate('/voice')
                    onCloseMobile?.()
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] hover:text-[var(--text-primary)]"
                >
                  <AudioWaveform className="h-3.5 w-3.5" />
                  <span>Voice Intelligence Mode</span>
                </button>
                <div className="my-1 h-px bg-[var(--border-subtle)]" />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[var(--color-error)] hover:bg-[var(--color-error-muted)]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}

            <div
              className={`flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-2 ${
                isCompact ? 'justify-center' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => (isCompact ? navigate('/settings') : setAccountMenuOpen((o) => !o))}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <SpeakerAvatar
                  initials={user?.avatarInitials || 'AM'}
                  name={user?.name || 'Alex Morgan'}
                  src={user?.avatarUrl}
                  color="#9177FF"
                  size="sm"
                />
                {!isCompact && (
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {user?.name || 'Alex Morgan'}
                    </div>
                    <div className="truncate text-[10px] text-[var(--text-muted)]">
                      {user?.shortRole || 'Product Lead'}
                    </div>
                  </div>
                )}
              </button>

              {!isCompact && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((o) => !o)}
                    className="rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    aria-label="Toggle account menu"
                  >
                    <ChevronsUpDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--color-error)]"
                    aria-label="Log out"
                    title="Log out"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside
        className={`hidden lg:block fixed inset-y-0 left-0 z-30 transition-[width] duration-200 ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Overlay Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  )
}
