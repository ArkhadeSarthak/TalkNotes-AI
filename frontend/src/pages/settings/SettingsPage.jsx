import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Cpu,
  Lock,
  Monitor,
  Palette,
  Shield,
  Trash2,
  Upload,
  User,
} from 'lucide-react'
import { GlassCard } from '../../components/common/GlassCard'
import { Modal } from '../../components/common/Modal'
import { SpeakerAvatar } from '../../components/common/SpeakerAvatar'
import { StatusBadge } from '../../components/common/StatusBadge'
import { useAuth, useTheme, useToast } from '../../hooks/useAppState'
import { authService } from '../../services/authService'
import { settingsService } from '../../services/settingsService'

const NAV_SECTIONS = [
  { id: 'profile', label: 'Profile Settings', icon: User },
  { id: 'appearance', label: 'Appearance & Theme', icon: Palette },
  { id: 'ai-engine', label: 'AI & Audio Engine', icon: Cpu },
  { id: 'security', label: 'Security & Account', icon: Shield },
]

export function SettingsPage() {
  const { user, updateProfile, logout } = useAuth()
  const { themeMode, setThemeMode, compactDensity, setCompactDensity } = useTheme()
  const { addToast } = useToast()
  const navigate = useNavigate()

  const [activeNav, setActiveNav] = useState('profile')
  const [savedSettings, setSavedSettings] = useState(() => settingsService.loadSettings())

  const [name, setName] = useState(user?.name || '')
  const [role, setRole] = useState(user?.role || 'Product Lead')
  const [draftTheme, setDraftTheme] = useState(themeMode)
  const [draftCompact, setDraftCompact] = useState(compactDensity)
  const [aiSettings, setAiSettings] = useState(savedSettings)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const fileInputRef = useRef(null)

  const isDirty =
    name !== (user?.name || '') ||
    role !== (user?.role || 'Product Lead') ||
    draftTheme !== themeMode ||
    draftCompact !== compactDensity ||
    JSON.stringify(aiSettings) !== JSON.stringify(savedSettings)

  const scrollToSection = (id) => {
    setActiveNav(id)
    document.getElementById(`settings-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const updatedUser = await settingsService.saveProfileAndSettings({
        fullName: name.trim() || user?.name,
        jobRole: role.trim() || user?.role,
        preferences: { ...aiSettings, compactDensity: draftCompact, themeMode: draftTheme },
      })
      updateProfile(updatedUser)
      setThemeMode(draftTheme)
      setCompactDensity(draftCompact)
      setSavedSettings(aiSettings)
      addToast({
        title: 'Settings saved',
        description: 'Profile and workspace preferences updated in PostgreSQL.',
        tone: 'success',
      })
    } catch (err) {
      addToast({ title: 'Save failed', description: err.message, tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const handleDiscard = () => {
    setName(user?.name || '')
    setRole(user?.role || 'Product Lead')
    setDraftTheme(themeMode)
    setDraftCompact(compactDensity)
    setAiSettings(savedSettings)
    addToast({ title: 'Changes discarded', tone: 'info' })
  }

  const handleAvatarSelect = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
    if (!allowedTypes.includes(file.type)) {
      addToast({
        title: 'Unsupported image format',
        description: 'Please choose a JPG, PNG, or WebP file.',
        tone: 'error',
      })
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      addToast({
        title: 'Image too large',
        description: 'Profile images must be 5 MB or smaller.',
        tone: 'error',
      })
      return
    }

    setAvatarBusy('upload')
    try {
      const updatedUser = await settingsService.uploadAvatar(file)
      updateProfile(updatedUser)
      addToast({
        title: 'Profile photo updated',
        description: 'Stored securely on Cloudinary and synced to your profile.',
        tone: 'success',
      })
    } catch (err) {
      addToast({ title: 'Avatar upload failed', description: err.message, tone: 'error' })
    } finally {
      setAvatarBusy(false)
    }
  }

  const handleRemoveAvatar = async () => {
    setAvatarBusy('remove')
    try {
      const updatedUser = await settingsService.removeAvatar()
      updateProfile(updatedUser)
      addToast({ title: 'Profile photo removed', tone: 'info' })
    } catch (err) {
      addToast({ title: 'Could not remove photo', description: err.message, tone: 'error' })
    } finally {
      setAvatarBusy(false)
    }
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    if (!currentPassword || newPassword.length < 8) {
      addToast({
        title: 'Invalid password fields',
        description: 'Enter your current password and a new password (min 8 chars).',
        tone: 'error',
      })
      return
    }
    try {
      await authService.changePassword(currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      addToast({ title: 'Password updated', description: 'Please sign in again.', tone: 'success' })
      await logout()
      navigate('/login')
    } catch (err) {
      addToast({ title: 'Password change failed', description: err.message, tone: 'error' })
    }
  }

  return (
    <div className="space-y-5 pb-20">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
            Workspace Configuration
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            Settings &amp; Workspace Control
          </h1>
        </div>
        <StatusBadge tone="green" dot>
          Connected to FastAPI + PostgreSQL
        </StatusBadge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-3 space-y-4 lg:sticky lg:top-20">
          <GlassCard className="p-2.5 space-y-1">
            {NAV_SECTIONS.map((sec) => {
              const Icon = sec.icon
              const active = activeNav === sec.id
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => scrollToSection(sec.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[var(--color-purple-muted)] text-[var(--text-primary)] border border-[var(--color-purple-border)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-card-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 ${active ? 'text-[var(--color-purple)]' : ''}`} />
                    <span>{sec.label}</span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                </button>
              )
            })}
          </GlassCard>
        </div>

        <div className="lg:col-span-9 space-y-5">
          {/* Profile */}
          <GlassCard id="settings-profile" className="p-5 sm:p-6 space-y-5">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Profile Settings</h2>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4">
              <div className="flex items-center gap-4 min-w-0">
                <SpeakerAvatar
                  initials={user?.avatarInitials || 'TN'}
                  name={name || 'User'}
                  src={user?.avatarUrl}
                  color="#9177FF"
                  size="lg"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {name || user?.name}
                    </span>
                    <StatusBadge tone="purple">{user?.tier || 'Pro Tier'}</StatusBadge>
                  </div>
                  <div className="truncate text-xs text-[var(--text-muted)]">{user?.email}</div>
                  <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                    Recommended 400x400px. JPG, PNG or WebP max 5MB.
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  onChange={handleAvatarSelect}
                  className="hidden"
                />
                {user?.avatarUrl && (
                  <button
                    type="button"
                    disabled={Boolean(avatarBusy)}
                    onClick={handleRemoveAvatar}
                    className="tn-btn-secondary text-xs disabled:opacity-50"
                  >
                    {avatarBusy === 'remove' ? 'Removing...' : 'Remove'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={Boolean(avatarBusy)}
                  onClick={() => fileInputRef.current?.click()}
                  className="tn-btn-primary text-xs disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{avatarBusy === 'upload' ? 'Uploading...' : 'Upload new photo'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-name" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Full Name
                </label>
                <input
                  id="set-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="tn-input"
                />
              </div>

              <div>
                <label htmlFor="set-role" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Job Role / Title
                </label>
                <input
                  id="set-role"
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="tn-input"
                />
              </div>
            </div>
          </GlassCard>

          {/* Theme */}
          <GlassCard id="settings-appearance" className="p-5 sm:p-6 space-y-5">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Appearance &amp; Theme
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {[
                { id: 'dark', title: 'Midnight Navy', desc: 'Default dark mode' },
                { id: 'light', title: 'Pure Light', desc: 'High-contrast daytime' },
                { id: 'light dark', title: 'System Sync', desc: 'Match OS schedule' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setDraftTheme(t.id)
                    setThemeMode(t.id)
                  }}
                  className={`rounded-xl border p-3.5 text-left transition-all ${
                    draftTheme === t.id
                      ? 'border-[var(--color-purple)] bg-[var(--color-purple-muted)] ring-1 ring-[var(--color-purple)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)]'
                  }`}
                >
                  <div className="text-xs font-semibold text-[var(--text-primary)]">{t.title}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{t.desc}</div>
                </button>
              ))}
            </div>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Compact Workspace Density
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Condenses transcript line-height and speech bubbles.
                </div>
              </div>
              <input
                type="checkbox"
                checked={draftCompact}
                onChange={(e) => {
                  setDraftCompact(e.target.checked)
                  setCompactDensity(e.target.checked)
                }}
                className="h-5 w-5 rounded"
              />
            </label>
          </GlassCard>

          {/* AI Engine */}
          <GlassCard id="settings-ai-engine" className="p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              AI &amp; Audio Engine
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="primary-lang" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Default Transcription Language
                </label>
                <select
                  id="primary-lang"
                  value={aiSettings.primaryLanguage}
                  onChange={(e) =>
                    setAiSettings((s) => ({ ...s, primaryLanguage: e.target.value }))
                  }
                  className="tn-input"
                >
                  <option>Auto Detect</option>
                  <option>English (US)</option>
                  <option>Hindi (hi)</option>
                  <option>Marathi (mr)</option>
                </select>
              </div>
            </div>
          </GlassCard>

          {/* Security */}
          <GlassCard id="settings-security" className="p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Security &amp; Account Control
            </h2>

            <form
              onSubmit={handleChangePassword}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <Lock className="h-4 w-4 text-[var(--color-purple)]" />
                <span>Change Password</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="tn-input text-xs"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 8 chars)"
                  className="tn-input text-xs"
                />
              </div>
              <button type="submit" className="tn-btn-secondary text-xs">
                Update Password
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4">
              <div className="flex items-start gap-3">
                <Monitor className="h-4 w-4 text-[var(--text-secondary)] mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Session Revocation
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Revoke all active JWT refresh tokens across your devices.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await logout()
                  navigate('/login')
                }}
                className="tn-btn-secondary text-xs py-1.5"
              >
                Log out all sessions
              </button>
            </div>

            <div className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-error)]">
                <AlertTriangle className="h-4 w-4" />
                <span>Danger Zone</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Permanently delete your account, audio files, transcripts, vector embeddings, and PDF exports.
              </p>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-error)] px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Account</span>
              </button>
            </div>
          </GlassCard>
        </div>
      </div>

      {isDirty && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[92vw] max-w-2xl rounded-2xl border border-[var(--color-purple-border)] bg-[var(--bg-elevated)] px-4 py-3 shadow-2xl flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[var(--text-primary)] font-medium">
            Unsaved changes detected
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleDiscard} className="tn-btn-secondary text-xs py-1.5">
              Discard
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="tn-btn-primary text-xs py-1.5"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </div>
      )}

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Confirm Account Deletion"
        subtitle="All recordings, transcripts, and vector embeddings will be permanently erased."
        footer={
          <>
            <button type="button" onClick={() => setDeleteOpen(false)} autoFocus className="tn-btn-secondary text-xs">
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await settingsService.deleteAccount()
                  await logout()
                  setDeleteOpen(false)
                  navigate('/login')
                } catch (err) {
                  addToast({ title: 'Delete failed', description: err.message, tone: 'error' })
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-error)] px-3.5 py-2 text-xs font-semibold text-white"
            >
              Confirm Delete
            </button>
          </>
        }
      >
        <p className="text-xs text-[var(--text-secondary)]">
          This action is irreversible and removes your account from PostgreSQL, private disk storage, and ChromaDB.
        </p>
      </Modal>
    </div>
  )
}
