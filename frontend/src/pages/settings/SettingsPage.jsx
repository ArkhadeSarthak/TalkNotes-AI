import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Cpu,
  Database,
  Lock,
  Monitor,
  Palette,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  User,
  Zap,
} from 'lucide-react'
import { GlassCard } from '../../components/common/GlassCard'
import { Modal } from '../../components/common/Modal'
import { SpeakerAvatar } from '../../components/common/SpeakerAvatar'
import { StatusBadge } from '../../components/common/StatusBadge'
import { useAuth, useTheme, useToast } from '../../hooks/useAppState'
import { settingsService } from '../../services/settingsService'

const NAV_SECTIONS = [
  { id: 'profile', label: 'Profile Settings', icon: User },
  { id: 'appearance', label: 'Appearance & Theme', icon: Palette },
  { id: 'ai-engine', label: 'AI & Audio Engine', icon: Cpu, pill: 'v3-Turbo' },
  { id: 'storage', label: 'Storage & Usage', icon: Database, pill: '42.8%' },
  { id: 'security', label: 'Security & Account', icon: Shield },
]

export function SettingsPage() {
  const { user, updateProfile, logout } = useAuth()
  const { themeMode, setThemeMode, compactDensity, setCompactDensity } = useTheme()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const photoInputRef = useRef(null)

  const [activeNav, setActiveNav] = useState('profile')
  const [savedSettings, setSavedSettings] = useState(() => settingsService.loadSettings())

  const [name, setName] = useState(user?.name || 'Alex Morgan')
  const [role, setRole] = useState(user?.role || 'Product Lead & AI Strategist')
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || null)
  const [draftTheme, setDraftTheme] = useState(themeMode)
  const [draftCompact, setDraftCompact] = useState(compactDensity)
  const [aiSettings, setAiSettings] = useState(savedSettings)

  const [auditOpen, setAuditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const isDirty =
    name !== (user?.name || 'Alex Morgan') ||
    role !== (user?.role || 'Product Lead & AI Strategist') ||
    avatarUrl !== (user?.avatarUrl || null) ||
    draftTheme !== themeMode ||
    draftCompact !== compactDensity ||
    JSON.stringify(aiSettings) !== JSON.stringify(savedSettings)

  const scrollToSection = (id) => {
    setActiveNav(id)
    const el = document.getElementById(`settings-${id}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handlePhotoUpload = (file) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      setAvatarUrl(reader.result)
    }
    reader.readAsDataURL(file)
  }

  const handleSave = async () => {
    const initials =
      name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0].toUpperCase())
        .join('') || 'AM'

    updateProfile({
      name: name.trim() || 'Alex Morgan',
      role: role.trim() || 'Product Lead & AI Strategist',
      shortRole: (role.trim() || 'Product Lead').split('&')[0].trim(),
      avatarInitials: initials,
      avatarUrl,
    })
    setThemeMode(draftTheme)
    setCompactDensity(draftCompact)
    await settingsService.saveSettings(aiSettings)
    setSavedSettings(aiSettings)
    addToast({
      title: 'Workspace settings saved',
      description: 'Profile, theme, and AI engine preferences updated.',
      tone: 'success',
    })
  }

  const handleDiscard = () => {
    setName(user?.name || 'Alex Morgan')
    setRole(user?.role || 'Product Lead & AI Strategist')
    setAvatarUrl(user?.avatarUrl || null)
    setDraftTheme(themeMode)
    setDraftCompact(compactDensity)
    setAiSettings(savedSettings)
    addToast({ title: 'Changes discarded', tone: 'info' })
  }

  return (
    <div className="space-y-5 pb-20">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
            <span>Workspace Configuration</span>
            <span className="tn-font-mono lowercase font-normal">v3.4.12 Enterprise Enclave</span>
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            Settings &amp; Workspace Control
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <StatusBadge tone="green" dot>
            Account Status: SOC2 Certified Enclave
          </StatusBadge>
          <button type="button" onClick={() => setAuditOpen(true)} className="tn-btn-secondary text-xs">
            Audit Logs
          </button>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sub-navigation */}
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
                  {sec.pill ? (
                    <span className="rounded bg-[var(--bg-card-secondary)] px-1.5 py-0.5 tn-font-mono text-[10px] text-[var(--color-green)]">
                      {sec.pill}
                    </span>
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  )}
                </button>
              )
            })}
          </GlassCard>

          <GlassCard className="p-3.5 space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Live Pipeline</span>
              <span className="font-medium text-[var(--color-green)]">Connected</span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              <span className="text-[var(--color-green)]">•</span> Model Latency: 1.18s
            </div>
          </GlassCard>
        </div>

        {/* Right Configuration Stack */}
        <div className="lg:col-span-9 space-y-5">
          {/* 1. Profile Settings */}
          <GlassCard id="settings-profile" className="p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Profile Settings</h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Manage your TalkNotes executive identity, audio synthesis metadata, and access credentials.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4">
              <div className="flex items-center gap-4">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={name}
                    className="h-14 w-14 rounded-full object-cover border border-[var(--color-purple-border)]"
                  />
                ) : (
                  <SpeakerAvatar
                    initials={user?.avatarInitials || 'AM'}
                    name={name}
                    color="#9177FF"
                    size="lg"
                  />
                )}
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{name}</span>
                    <StatusBadge tone="cyan">Enterprise Admin</StatusBadge>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Recommended 800x800px, JPG, PNG or WebP max 5MB.
                  </p>
                  <p className="text-[11px] text-[var(--color-green)]">
                    Voice biometrics: {user?.biometricsMatch || '99.4% Match Fingerprint'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => setAvatarUrl(null)}
                  className="tn-btn-secondary text-xs py-1.5"
                >
                  Remove
                </button>
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="tn-btn-primary text-xs py-1.5"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload new photo</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="set-name" className="font-medium text-[var(--text-secondary)]">
                    User Name
                  </label>
                  <span className="text-[11px] text-[var(--text-muted)]">Required</span>
                </div>
                <input
                  id="set-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="tn-input"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="set-role" className="font-medium text-[var(--text-secondary)]">
                    Job Role / Title
                  </label>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Contextual Synthesis Tag
                  </span>
                </div>
                <input
                  id="set-role"
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="tn-input"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="set-email" className="font-medium text-[var(--text-secondary)]">
                  Work Email
                </label>
                <span className="text-[11px] text-[var(--color-green)]">Primary SSO Verified</span>
              </div>
              <div className="relative">
                <input
                  id="set-email"
                  type="email"
                  readOnly
                  value={user?.email || 'alex.morgan@company.com'}
                  className="tn-input pr-24 opacity-90"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-[var(--color-green-border)] bg-[var(--color-green-muted)] px-2 py-0.5 text-[10px] font-medium text-[var(--color-green)]">
                  • Verified
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                SSO configured via Okta. Email address changes must be handled through your corporate IT portal.
              </p>
            </div>
          </GlassCard>

          {/* 2. Appearance & Theme */}
          <GlassCard id="settings-appearance" className="p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Appearance &amp; Theme
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Select interface canvas density, chromatic luminance, and high-frequency meeting readability modes.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {/* Midnight Navy */}
              <button
                type="button"
                onClick={() => {
                  setDraftTheme('dark')
                  setThemeMode('dark')
                }}
                className={`rounded-xl border p-3.5 text-left transition-all ${
                  draftTheme === 'dark'
                    ? 'border-[var(--color-purple)] bg-[var(--color-purple-muted)] ring-1 ring-[var(--color-purple)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="mb-3 h-20 rounded-lg border border-white/10 bg-[#0B1020] p-2.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <div className="flex gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-white/30" />
                      <span className="h-1.5 w-1.5 rounded-full bg-white/30" />
                    </div>
                    <span className="tn-font-mono text-[9px] text-[#737B94]">#0B1020</span>
                  </div>
                  <div className="flex gap-2">
                    <div className="h-7 w-7 rounded bg-[#151A2B]" />
                    <div className="flex-1 rounded bg-[#171C2E] p-1.5 space-y-1">
                      <div className="h-1.5 w-10 rounded bg-[#9177FF]" />
                      <div className="h-1 w-14 rounded bg-white/15" />
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      Midnight Navy
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">Default dark mode</div>
                  </div>
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                      draftTheme === 'dark'
                        ? 'border-[var(--color-purple)] bg-[var(--color-purple)] text-white'
                        : 'border-[var(--border-strong)]'
                    }`}
                  >
                    {draftTheme === 'dark' && <Check className="h-3 w-3" />}
                  </span>
                </div>
              </button>

              {/* Pure Light */}
              <button
                type="button"
                onClick={() => {
                  setDraftTheme('light')
                  setThemeMode('light')
                }}
                className={`rounded-xl border p-3.5 text-left transition-all ${
                  draftTheme === 'light'
                    ? 'border-[var(--color-purple)] bg-[var(--color-purple-muted)] ring-1 ring-[var(--color-purple)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="mb-3 h-20 rounded-lg border border-slate-200 bg-[#F8FAFC] p-2.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <div className="flex gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                    </div>
                    <span className="tn-font-mono text-[9px] text-slate-400">#F8FAFC</span>
                  </div>
                  <div className="flex gap-2">
                    <div className="h-7 w-7 rounded bg-slate-200" />
                    <div className="flex-1 rounded bg-white border border-slate-200 p-1.5 space-y-1">
                      <div className="h-1.5 w-10 rounded bg-[#6C4EF6]" />
                      <div className="h-1 w-14 rounded bg-slate-200" />
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      Pure Light
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">High-contrast daytime</div>
                  </div>
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                      draftTheme === 'light'
                        ? 'border-[var(--color-purple)] bg-[var(--color-purple)] text-white'
                        : 'border-[var(--border-strong)]'
                    }`}
                  >
                    {draftTheme === 'light' && <Check className="h-3 w-3" />}
                  </span>
                </div>
              </button>

              {/* System Sync */}
              <button
                type="button"
                onClick={() => {
                  setDraftTheme('light dark')
                  setThemeMode('light dark')
                }}
                className={`rounded-xl border p-3.5 text-left transition-all ${
                  draftTheme === 'light dark'
                    ? 'border-[var(--color-purple)] bg-[var(--color-purple-muted)] ring-1 ring-[var(--color-purple)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="mb-3 h-20 rounded-lg border border-[var(--border-subtle)] overflow-hidden grid grid-cols-2">
                  <div className="bg-[#0B1020] p-2 text-[9px] text-slate-400">Dark</div>
                  <div className="bg-[#F8FAFC] p-2 text-[9px] text-slate-700 text-right">Light</div>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      System Sync
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">Match OS schedule</div>
                  </div>
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                      draftTheme === 'light dark'
                        ? 'border-[var(--color-purple)] bg-[var(--color-purple)] text-white'
                        : 'border-[var(--border-strong)]'
                    }`}
                  >
                    {draftTheme === 'light dark' && <Check className="h-3 w-3" />}
                  </span>
                </div>
              </button>
            </div>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Compact Workspace Density
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Condenses transcript line-height and speech bubbles for higher information density.
                </div>
              </div>
              <input
                type="checkbox"
                checked={draftCompact}
                onChange={(e) => {
                  setDraftCompact(e.target.checked)
                  setCompactDensity(e.target.checked)
                }}
                className="h-5 w-5 rounded border-[var(--border-strong)]"
              />
            </label>
          </GlassCard>

          {/* 3. AI Synthesis & Audio Processing */}
          <GlassCard id="settings-ai-engine" className="p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                AI Synthesis &amp; Audio Processing
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Configure model inference accuracy, speaker embedding behavior, and zero-retention audio stem handling.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="ai-summary-style" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Executive Summary Configuration
                </label>
                <select
                  id="ai-summary-style"
                  value={aiSettings.defaultSummaryStyle}
                  onChange={(e) =>
                    setAiSettings((s) => ({ ...s, defaultSummaryStyle: e.target.value }))
                  }
                  className="tn-input"
                >
                  <option>Overview Executive Summary</option>
                  <option>5-Line Action Brief</option>
                  <option>Technical Architecture Digest</option>
                </select>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Applied automatically when opening completed recording sessions.
                </p>
              </div>

              <div>
                <label htmlFor="ai-model" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Transcription Model
                </label>
                <select
                  id="ai-model"
                  value={aiSettings.transcriptionModel}
                  onChange={(e) =>
                    setAiSettings((s) => ({ ...s, transcriptionModel: e.target.value }))
                  }
                  className="tn-input"
                >
                  <option>Whisper v3 Turbo HD (Default - Sub-1.2s)</option>
                  <option>Whisper Large v3 Precision</option>
                  <option>TalkNotes Ultra-Whisper v4</option>
                </select>
                <p className="mt-1 text-[11px] text-[var(--color-green)]">
                  Real-time throughput: 48x playback factor
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <label className="flex items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4 cursor-pointer">
                <div className="flex items-start gap-3">
                  <Sparkles className="h-4 w-4 text-[var(--color-purple)] mt-0.5 shrink-0" />
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                      <span>Automatic Speaker Diarization</span>
                      <StatusBadge tone={aiSettings.speakerDiarization ? 'green' : 'neutral'}>
                        {aiSettings.speakerDiarization ? 'Active' : 'Off'}
                      </StatusBadge>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      Identify and label up to 15 distinct speakers per meeting using voice embeddings.
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={aiSettings.speakerDiarization}
                  onChange={(e) =>
                    setAiSettings((s) => ({ ...s, speakerDiarization: e.target.checked }))
                  }
                  className="h-5 w-5 rounded"
                />
              </label>

              <label className="flex items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4 cursor-pointer">
                <div className="flex items-start gap-3">
                  <Lock className="h-4 w-4 text-[var(--color-cyan)] mt-0.5 shrink-0" />
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                      <span>Audio Stem Preservation</span>
                      <StatusBadge tone={aiSettings.audioStemPreservation ? 'purple' : 'neutral'}>
                        {aiSettings.audioStemPreservation ? 'Enabled' : 'Disabled'}
                      </StatusBadge>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      Strict Zero-Retention Enclave: Purge raw WAV audio stems after 24 hrs while retaining vector text embeddings.
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={aiSettings.audioStemPreservation}
                  onChange={(e) =>
                    setAiSettings((s) => ({ ...s, audioStemPreservation: e.target.checked }))
                  }
                  className="h-5 w-5 rounded"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="primary-lang" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Primary Transcription Language
                </label>
                <select
                  id="primary-lang"
                  value={aiSettings.primaryLanguage}
                  onChange={(e) =>
                    setAiSettings((s) => ({ ...s, primaryLanguage: e.target.value }))
                  }
                  className="tn-input"
                >
                  <option>English (US)</option>
                  <option>English (UK)</option>
                  <option>Spanish (ES)</option>
                  <option>German (DE)</option>
                </select>
              </div>

              <div>
                <label htmlFor="multi-lang" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Multilingual Secondary Support
                </label>
                <select
                  id="multi-lang"
                  value={aiSettings.multilingualSupport}
                  onChange={(e) =>
                    setAiSettings((s) => ({ ...s, multilingualSupport: e.target.value }))
                  }
                  className="tn-input"
                >
                  <option>Auto-detect (98 languages supported)</option>
                  <option>English + European Languages</option>
                  <option>Strict Single-Language Mode</option>
                </select>
              </div>
            </div>
          </GlassCard>

          {/* 4. Storage & GPU Usage */}
          <GlassCard id="settings-storage" className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Storage &amp; GPU Usage
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Real-time compute breakdown and cluster quota analytics for billing cycle #2024-Q3.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  addToast({
                    title: 'Enterprise Unlimited Inquiry',
                    description: 'Account executive notified for custom H100 cluster allocation.',
                    tone: 'info',
                  })
                }
                className="tn-btn-primary text-xs py-1.5"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Upgrade to Enterprise Unlimited</span>
              </button>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  Audio Storage Allocation
                </span>
                <span className="tn-font-mono text-[var(--text-primary)]">
                  42.8 hrs / 100 hrs used (42.8%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-card)]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#9177FF] via-[#77C8FF] to-[#45D6AD]"
                  style={{ width: '42.8%' }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>0 hrs</span>
                <span className="text-[var(--color-green)]">• 57.2 hrs headroom remaining</span>
                <span>100 hrs Tier Quota</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <GlassCard secondary className="p-4 space-y-1">
                <div className="text-[11px] text-[var(--text-muted)]">Indexed Meetings &amp; Stems</div>
                <div className="text-base font-bold text-[var(--text-primary)]">24 active meetings</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  142 audio stems, 3.4M tokens indexed in vector graph
                </div>
              </GlassCard>
              <GlassCard secondary className="p-4 space-y-1">
                <div className="text-[11px] text-[var(--text-muted)]">Neural GPU Compute</div>
                <div className="text-base font-bold text-[var(--text-primary)]">
                  18.4 GPU compute hours
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Consolidated compute across NVIDIA H100 cluster
                </div>
              </GlassCard>
            </div>
          </GlassCard>

          {/* 5. Security & Account Control */}
          <GlassCard id="settings-security" className="p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Security &amp; Account Control
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Manage encrypted access tokens, credential invalidation, and data erasure mandates.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4">
              <div className="flex items-start gap-3">
                <Monitor className="h-4 w-4 text-[var(--text-secondary)] mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Active Session Management
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Currently authenticated on 3 devices: macOS (San Francisco), iOS App, Chrome Web Enclave
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  addToast({
                    title: 'All active sessions revoked',
                    description: 'Redirecting to re-authenticate.',
                    tone: 'info',
                  })
                  logout()
                  navigate('/login')
                }}
                className="tn-btn-secondary text-xs py-1.5"
              >
                Log out of all active sessions
              </button>
            </div>

            <div className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-error)]">
                <AlertTriangle className="h-4 w-4" />
                <span>Danger Zone</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Account destruction permanently wipes all transcribed recordings, speaker diarization
                profiles, Jira/Notion sync bridges, and conversational vector graphs. This operation
                cannot be reversed.
              </p>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-[var(--color-error)]">
                  Permanent purge requires 2FA confirmation
                </span>
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error)] px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Account &amp; Purge Knowledge Graph</span>
                </button>
              </div>
            </div>
          </GlassCard>
        </div>
      </div>

      {/* Floating Unsaved Changes Bar */}
      {isDirty && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[92vw] max-w-2xl rounded-2xl border border-[var(--color-purple-border)] bg-[var(--bg-elevated)] px-4 py-3 shadow-2xl flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[var(--text-primary)] font-medium">
            Unsaved changes detected in Profile &amp; AI Engine configurations
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleDiscard} className="tn-btn-secondary text-xs py-1.5">
              Discard
            </button>
            <button type="button" onClick={handleSave} className="tn-btn-primary text-xs py-1.5">
              <Check className="h-3.5 w-3.5" />
              <span>Save Changes</span>
            </button>
          </div>
        </div>
      )}

      {/* Audit Logs Modal */}
      <Modal
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        title="SOC2 Enclave Audit Logs"
        subtitle="Cryptographically signed workspace telemetry"
        footer={
          <button type="button" onClick={() => setAuditOpen(false)} className="tn-btn-primary text-xs">
            Close
          </button>
        }
      >
        <div className="space-y-2 tn-font-mono text-[11px] text-[var(--text-secondary)]">
          <div className="rounded-lg bg-[var(--bg-card-secondary)] p-2.5 border border-[var(--border-subtle)]">
            [2026-12-01 10:42:08] OKTA_SSO_LOGIN — alex.morgan@company.com (Node IAD1)
          </div>
          <div className="rounded-lg bg-[var(--bg-card-secondary)] p-2.5 border border-[var(--border-subtle)]">
            [2026-12-01 10:30:14] ZERO_RETENTION_PURGE — rec_8f99d10 raw PCM purged
          </div>
          <div className="rounded-lg bg-[var(--bg-card-secondary)] p-2.5 border border-[var(--border-subtle)]">
            [2026-11-30 18:12:41] KMS_KEY_ROTATION — Customer-held AES-256 key verified
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Confirm Account & Knowledge Graph Purge"
        subtitle="This action permanently deletes all transcripts, vector graphs, and speaker profiles."
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteOpen(false)}
              autoFocus
              className="tn-btn-secondary text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteOpen(false)
                logout()
                addToast({
                  title: 'Demo session cleared',
                  description: 'Workspace purge simulated safely.',
                  tone: 'info',
                })
                navigate('/login')
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-error)] px-3.5 py-2 text-xs font-semibold text-white"
            >
              Confirm Purge
            </button>
          </>
        }
      >
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          In a production deployment, this requires hardware 2FA verification and initiates an
          irreversible cryptographic wipe across all SOC2 enclave nodes.
        </p>
      </Modal>
    </div>
  )
}
