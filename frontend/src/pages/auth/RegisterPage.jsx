import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Star,
  User,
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

function evaluatePassword(pw) {
  let score = 0
  if (pw.length >= 8) score += 1
  if (pw.length >= 12) score += 1
  if (/[A-Z]/.test(pw)) score += 1
  if (/[^A-Za-z0-9]/.test(pw)) score += 1
  const labels = ['Weak', 'Fair', 'Good', 'Strong', 'Enterprise Grade Strength']
  return {
    score,
    label: pw ? labels[score] : 'Enter password',
    details: `${pw.length} chars${/[^A-Za-z0-9]/.test(pw) ? ' • symbol' : ''}${
      /[A-Z]/.test(pw) ? ' • uppercase' : ''
    }`,
  }
}

export function RegisterPage() {
  const navigate = useNavigate()
  const { register, loading } = useAuth()
  const { addToast } = useToast()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [agreed, setAgreed] = useState(true)
  const [touched, setTouched] = useState({})
  const [error, setError] = useState('')

  const strength = useMemo(() => evaluatePassword(password), [password])
  const passwordsMatch = Boolean(password && confirmPassword && password === confirmPassword)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setTouched({ fullName: true, email: true, password: true, confirmPassword: true })
    setError('')

    if (!fullName.trim()) {
      setError('Full name is required.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid work email address.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (!passwordsMatch) {
      setError('Passwords do not match.')
      return
    }
    if (!agreed) {
      setError('You must agree to the Terms of Service and Privacy Policy.')
      return
    }

    try {
      await register({ fullName, email, password })
      addToast({
        title: 'Enterprise Workspace Created',
        description: '14-day free trial activated with zero-retention defaults.',
        tone: 'success',
      })
      navigate('/')
    } catch (err) {
      setError(err.message || 'Registration failed.')
    }
  }

  return (
    <div className="min-h-dvh grid grid-cols-1 lg:grid-cols-2 bg-[var(--bg-main)]">
      {/* Left Registration Column */}
      <motion.div
        initial={{ opacity: 0, x: -12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.28 }}
        className="flex flex-col justify-between px-6 py-7 sm:px-12 lg:px-14 border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)]"
      >
        <div className="flex items-center justify-between gap-3">
          <BrandLogo />
          <Link to="/login" className="tn-btn-secondary text-xs py-1.5 px-3">
            <span>Enterprise Portal</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mx-auto my-8 w-full max-w-lg space-y-5">
          <div>
            <StatusBadge tone="green" dot>
              14-Day Free Enterprise Trial • No credit card required
            </StatusBadge>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Create your workspace
            </h1>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              Turn your team&apos;s conversations into verifiable action items, decisions, and
              searchable intelligence.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() =>
                addToast({
                  title: 'Google Workspace SSO not configured',
                  description: 'Create an account with your work email below.',
                  tone: 'info',
                })
              }
              className="tn-btn-secondary py-2.5 justify-center"
            >
              <GoogleIcon />
              <span>Sign up with Google Workspace</span>
            </button>
            <button
              type="button"
              onClick={() =>
                addToast({
                  title: 'SAML SSO not configured',
                  description: 'Create an account with your work email below.',
                  tone: 'info',
                })
              }
              className="tn-btn-secondary py-2.5 justify-center"
            >
              <KeyRound className="h-4 w-4 text-[var(--color-cyan)]" />
              <span>Sign up with SAML SSO</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
            <span className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
              Or register with work email
            </span>
            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] px-3.5 py-2.5 text-xs text-[var(--color-error)]"
              >
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="reg-name" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Full Name <span className="text-[var(--color-purple)]">*</span>
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    id="reg-name"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    onBlur={() => setTouched((t) => ({ ...t, fullName: true }))}
                    aria-invalid={touched.fullName && !fullName.trim()}
                    className="tn-input pl-9"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Work Email <span className="text-[var(--color-purple)]">*</span>
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    id="reg-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    spellCheck={false}
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                    aria-invalid={touched.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)}
                    className="tn-input pl-9"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="reg-password" className="text-xs font-medium text-[var(--text-secondary)]">
                  Password <span className="text-[var(--color-purple)]">*</span>
                </label>
                <span className="tn-font-mono text-[11px] text-[var(--text-muted)]">Min. 8 characters</span>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="tn-input pl-9 pr-10"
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

              {/* 4-segment strength bar */}
              <div className="mt-2 grid grid-cols-4 gap-1.5" aria-hidden="true">
                {[1, 2, 3, 4].map((seg) => (
                  <div
                    key={seg}
                    className={`h-1.5 rounded-full transition-colors ${
                      strength.score >= seg
                        ? strength.score >= 4
                          ? 'bg-[var(--color-green)]'
                          : strength.score >= 2
                          ? 'bg-[var(--color-purple)]'
                          : 'bg-[var(--color-warning)]'
                        : 'bg-[var(--bg-card-secondary)]'
                    }`}
                  />
                ))}
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1 font-medium text-[var(--color-green)]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {strength.label}
                </span>
                <span className="tn-font-mono text-[var(--text-muted)]">{strength.details}</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="reg-confirm" className="text-xs font-medium text-[var(--text-secondary)]">
                  Confirm Password <span className="text-[var(--color-purple)]">*</span>
                </label>
                {passwordsMatch && (
                  <span className="text-[11px] font-medium text-[var(--color-green)]">
                    ✓ Passwords match
                  </span>
                )}
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  id="reg-confirm"
                  name="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, confirmPassword: true }))}
                  aria-invalid={touched.confirmPassword && !passwordsMatch}
                  className="tn-input pl-9 pr-10"
                />
                {passwordsMatch && (
                  <CheckCircle2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-green)]" />
                )}
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[var(--border-strong)]"
              />
              <span>
                I agree to the{' '}
                <a href="#terms" onClick={(e) => e.preventDefault()} className="text-[var(--color-purple)] hover:underline">
                  Terms of Service
                </a>{' '}
                and{' '}
                <a href="#privacy" onClick={(e) => e.preventDefault()} className="text-[var(--color-purple)] hover:underline">
                  Privacy Policy
                </a>
                , including strict zero-retention audio storage.
              </span>
            </label>

            <button type="submit" disabled={loading} className="tn-btn-primary w-full py-3 text-sm">
              <span>{loading ? 'Provisioning Workspace...' : 'Create Enterprise Account'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>

        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>Already have an account?</span>
          <Link to="/login" className="font-semibold text-[var(--color-purple)] hover:underline">
            Sign in →
          </Link>
        </div>
      </motion.div>

      {/* Right Multimodal Live Intelligence Stream */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-14 bg-[radial-gradient(ellipse_at_top_right,rgba(145,119,255,0.14),transparent_55%),var(--bg-card-secondary)]"
      >
        {/* Top Node Telemetry */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px]">
          <span className="inline-flex items-center gap-2 text-[var(--text-primary)] font-medium">
            <span className="h-2 w-2 rounded-full bg-[var(--color-green)]" />
            Whisper v3 Diarization Node • 99.99% Uptime
          </span>
          <div className="flex items-center gap-4 text-[var(--text-muted)]">
            <span>
              Latency: <strong className="text-[var(--color-green)]">24ms</strong>
            </span>
            <span>SOC2 Type II</span>
          </div>
        </div>

        {/* Center Intelligence Stream */}
        <div className="mx-auto my-8 w-full max-w-lg space-y-4">
          <GlassCard className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-bold tracking-widest uppercase text-[var(--color-purple)]">
                  Multimodal
                </span>
                <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  Live Intelligence Stream
                </span>
              </div>
              <StatusBadge tone="purple">100% Citation Match</StatusBadge>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <SpeakerAvatar initials="ER" name="Elena Rostova" color="#9177FF" size="xs" />
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Elena Rostova <span className="text-[var(--text-muted)] font-normal">(VP Eng)</span>
                  </span>
                </div>
                <span className="tn-font-mono text-[11px] text-[var(--text-muted)]">[14:20]</span>
              </div>

              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                &ldquo;
                <mark className="rounded bg-[var(--color-purple-muted)] px-1 py-0.5 text-[var(--text-primary)]">
                  Approved $45,000 monthly burst pool for H100 GPU inference clusters.
                </mark>{' '}
                Priya, take lead on testing diarization latency on the new node.&rdquo;
              </p>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1 h-4" aria-hidden="true">
                  {[40, 85, 65, 100, 50, 90, 70, 55, 80, 45].map((h, i) => (
                    <span
                      key={i}
                      style={{ height: `${h}%` }}
                      className="w-1 rounded-full bg-[var(--color-purple)] opacity-80"
                    />
                  ))}
                </div>
                <span className="tn-font-mono text-[10px] text-[var(--text-muted)]">
                  Audio Hash: #7f9a2e
                </span>
              </div>
            </div>

            <div className="flex justify-center">
              <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--color-purple)]">
                <ArrowDown className="h-3.5 w-3.5" />
              </span>
            </div>

            <div className="rounded-xl border border-[var(--color-green-border)] bg-[var(--color-green-muted)] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-green)]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Synthesized Action Item
                </span>
                <StatusBadge tone="green">High Priority</StatusBadge>
              </div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Priya K. — Finalize multi-speaker diarization benchmarks (Due Oct 22)
              </p>
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>Source: Audio stream segment #42</span>
                <span className="text-[var(--color-cyan)] font-medium">Sync to Jira ↗</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <GlassCard secondary className="p-3 text-center">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Speaker ID</div>
                <div className="mt-0.5 text-xs font-semibold text-[var(--text-primary)]">99.8% Accuracy</div>
              </GlassCard>
              <GlassCard secondary className="p-3 text-center">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Retention</div>
                <div className="mt-0.5 text-xs font-semibold text-[var(--color-green)]">0-Day Storage</div>
              </GlassCard>
              <GlassCard secondary className="p-3 text-center">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Integrations</div>
                <div className="mt-0.5 text-xs font-semibold text-[var(--color-purple)]">Slack &amp; Jira</div>
              </GlassCard>
            </div>
          </GlassCard>

          <GlassCard className="p-4 space-y-3">
            <p className="text-xs italic text-[var(--text-secondary)]">
              &ldquo;TalkNotes cut our post-meeting documentation time by 85%. The transcript
              citations make every action item verifiable.&rdquo;
            </p>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <SpeakerAvatar initials="MV" name="Mark Vance" color="#77C8FF" size="sm" />
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">Mark Vance</div>
                  <div className="text-[10px] text-[var(--text-muted)]">CTO at FinTech Global</div>
                </div>
              </div>
              <div className="flex items-center gap-0.5 text-[#F5B86B]" aria-label="5 out of 5 stars">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="h-3.5 w-3.5 fill-current" />
                ))}
              </div>
            </div>
          </GlassCard>
        </div>

        {/* Trust Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-[var(--text-muted)]">
          <span>
            Trusted by <strong className="text-[var(--text-primary)]">1,200+</strong> forward-thinking
            product &amp; engineering teams
          </span>
          <div className="flex items-center gap-3">
            <span>HIPAA Ready</span>
            <span>GDPR Compliant</span>
            <span>ISO 27001</span>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
