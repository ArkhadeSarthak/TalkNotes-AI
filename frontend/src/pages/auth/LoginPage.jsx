import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react'
import { BrandLogo } from '../../components/common/BrandLogo'
import { GlassCard } from '../../components/common/GlassCard'
import { StatusBadge } from '../../components/common/StatusBadge'
import { SpeakerAvatar } from '../../components/common/SpeakerAvatar'
import { useAuth, useToast } from '../../hooks/useAppState'

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12S6.8 21.5 12 21.5c6.9 0 9.1-4.8 9.1-7.3 0-.5 0-.9-.1-1.3H12z"
      />
      <path
        fill="#34A853"
        d="M3.7 7.4l3.2 2.3C7.8 7.5 9.7 6 12 6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 8.2 2.5 5 4.7 3.7 7.4z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.5c2.6 0 4.8-.9 6.4-2.4l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2l-3.2 2.4c1.4 3.4 4.8 5.7 8.9 5.7z"
      />
      <path
        fill="#4285F4"
        d="M21.1 14.2c.1-.4.1-.8.1-1.3h-9.2v3.9h5.5c-.3 1.4-1.1 2.4-2.1 3.1l3 2.5c1.8-1.7 2.7-4.1 2.7-8.2z"
      />
    </svg>
  )
}

export function LoginPage() {
  const navigate = useNavigate()
  const { login, loginWithSSO, loading } = useAuth()
  const { addToast } = useToast()

  const [email, setEmail] = useState('alex.morgan@company.com')
  const [password, setPassword] = useState('••••••••••••')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [touched, setTouched] = useState({})
  const [formError, setFormError] = useState('')

  const emailError =
    touched.email && (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      ? 'Enter a valid work email address.'
      : ''
  const passwordError =
    touched.password && password.length < 6 ? 'Password must be at least 6 characters.' : ''

  const handleSubmit = async (e) => {
    e.preventDefault()
    setTouched({ email: true, password: true })
    setFormError('')

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
      setFormError('Please provide a valid work email and password.')
      return
    }

    try {
      await login({ email, password, rememberMe })
      addToast({ title: 'Signed in to TalkNotes AI', description: `Workspace active for ${email}`, tone: 'success' })
      navigate('/')
    } catch (err) {
      setFormError(err.message || 'Authentication failed.')
    }
  }

  const handleSSO = async (provider) => {
    try {
      await loginWithSSO(provider)
      addToast({
        title: `${provider === 'google' ? 'Google Workspace' : 'SAML / Okta SSO'} verified`,
        description: 'Zero-retention session established.',
        tone: 'success',
      })
      navigate('/')
    } catch (err) {
      setFormError(err.message || 'SSO authentication failed.')
    }
  }

  return (
    <div className="min-h-dvh grid grid-cols-1 lg:grid-cols-2 bg-[var(--bg-main)]">
      {/* Left Auth Column */}
      <motion.div
        initial={{ opacity: 0, x: -12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.28 }}
        className="flex flex-col justify-between px-6 py-7 sm:px-12 lg:px-16 border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)]"
      >
        {/* Top Brand Row */}
        <div className="flex items-center justify-between gap-3">
          <BrandLogo />
          <StatusBadge tone="green" dot>
            Core v2.4 Online
          </StatusBadge>
        </div>

        {/* Form Container */}
        <div className="mx-auto my-8 w-full max-w-md">
          <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)]">Welcome back</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Sign in to access your meeting intelligence and diarized audio transcripts.
          </p>

          {/* SSO Buttons */}
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleSSO('google')}
              disabled={loading}
              className="tn-btn-secondary py-2.5 justify-center"
            >
              <GoogleIcon />
              <span>Google Workspace</span>
            </button>
            <button
              type="button"
              onClick={() => handleSSO('okta')}
              disabled={loading}
              className="tn-btn-secondary py-2.5 justify-center"
            >
              <Building2 className="h-4 w-4 text-[var(--color-cyan)]" aria-hidden="true" />
              <span>SAML / Okta SSO</span>
            </button>
          </div>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
            <span className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
              Or continue with work email
            </span>
            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {formError && (
              <div
                role="alert"
                className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] px-3.5 py-2.5 text-xs text-[var(--color-error)]"
              >
                {formError}
              </div>
            )}

            <div>
              <label
                htmlFor="login-email"
                className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
              >
                Work Email
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  spellCheck={false}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                  aria-invalid={Boolean(emailError)}
                  aria-describedby={emailError ? 'login-email-err' : undefined}
                  placeholder="alex.morgan@company.com"
                  className="tn-input pl-10"
                />
              </div>
              {emailError && (
                <p id="login-email-err" className="mt-1 text-xs text-[var(--color-error)]">
                  {emailError}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                  aria-invalid={Boolean(passwordError)}
                  aria-describedby={passwordError ? 'login-pass-err' : undefined}
                  className="tn-input pl-10 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {passwordError && (
                <p id="login-pass-err" className="mt-1 text-xs text-[var(--color-error)]">
                  {passwordError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--border-strong)] bg-[var(--bg-input)]"
                />
                <span>Remember me for 30 days</span>
              </label>

              <Link
                to="/forgot-password"
                className="text-xs font-medium text-[var(--color-purple)] hover:underline"
              >
                Forgot password?
              </Link>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="tn-btn-primary w-full py-3 text-sm mt-2"
            >
              <span>{loading ? 'Authenticating...' : 'Sign In to TalkNotes'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-4 py-3 text-center text-xs text-[var(--text-secondary)]">
            Don&apos;t have an enterprise account?{' '}
            <Link to="/register" className="font-semibold text-[var(--color-purple)] hover:underline">
              Sign up for a 14-day free trial
            </Link>
          </div>
        </div>

        {/* Footer Security Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-[var(--text-muted)]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-[var(--color-green)]" />
              SOC2 Type II Certified
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-[var(--color-purple)]" />
              256-bit AES
            </span>
            <span>Zero-Retention Default</span>
          </div>
          <span>TalkNotes Engine © 2025</span>
        </div>
      </motion.div>

      {/* Right Intelligence Preview Column */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35 }}
        className="relative flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-14 bg-[radial-gradient(ellipse_at_top_right,rgba(145,119,255,0.16),transparent_55%),var(--bg-card-secondary)]"
      >
        {/* Top Telemetry Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-1.5 text-xs text-[var(--text-secondary)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--color-purple)]" />
            Whisper v3 Turbo • 48kHz HD Audio
          </span>
          <span className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <span className="h-2 w-2 rounded-full bg-[var(--color-green)]" />
            Ultra-low Latency Node: IAD1
          </span>
        </div>

        {/* Center Intelligence Card */}
        <div className="mx-auto my-8 w-full max-w-lg space-y-4">
          <GlassCard accentTop className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <StatusBadge tone="purple">SPEAKER 02 • SRE Core</StatusBadge>
                <span className="tn-font-mono text-xs text-[var(--text-muted)]">00:18:42</span>
              </div>
              <div className="flex items-end gap-1 h-4" aria-hidden="true">
                {[55, 90, 45, 100, 70, 60, 85].map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${h}%`, animationDelay: `${i * 0.1}s` }}
                    className="w-1 rounded-full bg-[var(--color-purple)] tn-eq-bar"
                  />
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4">
              <div className="flex items-center gap-2.5 mb-2">
                <SpeakerAvatar initials="SL" name="Sarah Lin" color="#77C8FF" size="sm" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Sarah Lin (Lead Architect)
                </span>
              </div>
              <p className="text-xs italic leading-relaxed text-[var(--text-secondary)]">
                &ldquo;Deploying Whisper v3 pipeline to staging cluster... verified 99.4% diarization
                accuracy across 4 simultaneous speakers.&rdquo;
              </p>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[var(--color-green)]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Synthesized Insight
                </span>
                <span className="text-[var(--text-muted)]">Confidence: 99.8%</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Linear issue <span className="text-[var(--color-cyan)] font-medium">#ENG-8821</span>{' '}
                automatically dispatched to EMEA staging team with timestamped snippet.
              </p>
            </div>
          </GlassCard>

          {/* 3 Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <GlassCard className="p-4 space-y-2">
              <CheckCircle2 className="h-4 w-4 text-[var(--color-green)]" />
              <div className="text-lg font-bold text-[var(--text-primary)]">99.4%</div>
              <div className="text-[11px] text-[var(--text-muted)] leading-snug">
                Transcription Accuracy
              </div>
            </GlassCard>

            <GlassCard className="p-4 space-y-2">
              <FileText className="h-4 w-4 text-[var(--color-purple)]" />
              <div className="text-lg font-bold text-[var(--text-primary)]">5-Line</div>
              <div className="text-[11px] text-[var(--text-muted)] leading-snug">
                Executive Synthesis
              </div>
            </GlassCard>

            <GlassCard className="p-4 space-y-2">
              <Shield className="h-4 w-4 text-[var(--color-cyan)]" />
              <div className="text-lg font-bold text-[var(--text-primary)]">Zero Audio</div>
              <div className="text-[11px] text-[var(--text-muted)] leading-snug">
                Retention Enclave
              </div>
            </GlassCard>
          </div>
        </div>

        {/* Bottom Node Specs */}
        <div className="flex flex-wrap items-center justify-center sm:justify-between gap-4 text-[11px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Zap className="h-3.5 w-3.5 text-[var(--color-purple)]" />
            Real-time ASR &lt; 380ms
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-[var(--color-green)]" />
            Customer-Held KMS Keys
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--color-green)]" />
            Tier-4 Isolated Infrastructure
          </span>
        </div>
      </motion.div>
    </div>
  )
}
