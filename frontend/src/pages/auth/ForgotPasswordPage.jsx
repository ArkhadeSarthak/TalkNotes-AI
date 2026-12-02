import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Headphones,
  Info,
  KeyRound,
  Lock,
  Mail,
  MonitorX,
  Send,
  Shield,
} from 'lucide-react'
import { BrandLogo } from '../../components/common/BrandLogo'
import { GlassCard } from '../../components/common/GlassCard'
import { StatusBadge } from '../../components/common/StatusBadge'
import { authService } from '../../services/authService'
import { useToast } from '../../hooks/useAppState'

const PROTECTION_BARS = [
  { h: 28, color: '#9177FF' },
  { h: 42, color: '#77C8FF' },
  { h: 74, color: '#77C8FF' },
  { h: 68, color: '#9177FF' },
  { h: 92, color: '#45D6AD' },
  { h: 52, color: '#9177FF' },
  { h: 78, color: '#77C8FF' },
  { h: 86, color: '#9177FF' },
  { h: 44, color: '#45D6AD' },
  { h: 64, color: '#77C8FF' },
  { h: 28, color: '#9177FF' },
]

export function ForgotPasswordPage() {
  const { addToast } = useToast()
  const [email, setEmail] = useState('')
  const [viewMode, setViewMode] = useState('form') // 'form' | 'sent'
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [resetDone, setResetDone] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid work email address.')
      return
    }
    setLoading(true)
    try {
      await authService.requestPasswordReset(email)
      setViewMode('sent')
      addToast({
        title: 'Reset request submitted',
        description: `If an account exists for ${email}, a reset token was logged for local dev.`,
        tone: 'success',
      })
    } catch (err) {
      setError(err.message || 'Unable to dispatch reset link.')
    } finally {
      setLoading(false)
    }
  }

  const handleCompleteReset = async (e) => {
    e.preventDefault()
    setError('')
    if (!resetToken.trim() || newPassword.length < 8) {
      setError('Enter the reset token and a new password (min 8 chars).')
      return
    }
    setLoading(true)
    try {
      await authService.resetPassword(resetToken.trim(), newPassword)
      setResetDone(true)
      addToast({ title: 'Password updated', description: 'You can now sign in with your new password.', tone: 'success' })
    } catch (err) {
      setError(err.message || 'Invalid or expired reset token.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh flex flex-col justify-between bg-[var(--bg-main)] px-6 py-7 sm:px-10">
      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
        <BrandLogo subtitle="Autonomous Meeting Intelligence" />
        <Link to="/login" className="tn-btn-secondary text-xs">
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Login</span>
        </Link>
      </header>

      {/* Main Centered Content */}
      <motion.main
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="mx-auto my-10 grid w-full max-w-5xl grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* Left Reset Card */}
        <GlassCard accentTop className="lg:col-span-7 p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <StatusBadge tone="green" dot>
              <span className="tn-font-mono">AUTH GATE // SSL-ENCRYPTED</span>
            </StatusBadge>
            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('form')}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${
                  viewMode === 'form'
                    ? 'bg-[var(--color-purple)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Form
              </button>
              <button
                type="button"
                onClick={() => setViewMode('sent')}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${
                  viewMode === 'sent'
                    ? 'bg-[var(--color-purple)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Sent Preview
              </button>
            </div>
          </div>

          {viewMode === 'form' ? (
            <>
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--color-purple)]">
                  <Shield className="h-5 w-5" />
                </div>
                <div>
                  <StatusBadge tone="neutral">Single-Sign Recovery</StatusBadge>
                  <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
                    Reset your password
                  </h1>
                </div>
              </div>

              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Enter the work email associated with your TalkNotes AI account, and we&apos;ll send
                an encrypted reset link valid for 15 minutes.
              </p>

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] px-3.5 py-2.5 text-xs text-[var(--color-error)]"
                  >
                    {error}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="reset-email" className="text-xs font-medium text-[var(--text-primary)]">
                      Work Email Address <span className="text-[var(--color-purple)]">*</span>
                    </label>
                    <span className="tn-font-mono text-[11px] text-[var(--text-muted)]">
                      SSO Domain Match Enforced
                    </span>
                  </div>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      id="reset-email"
                      name="email"
                      type="email"
                      autoComplete="username"
                      spellCheck={false}
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="tn-input pl-10"
                      placeholder="alex.morgan@company.com"
                    />
                  </div>
                  <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <Info className="h-3.5 w-3.5 text-[var(--color-purple)]" />
                    Make sure this is the email you use to sign in to your team workspace.
                  </p>
                </div>

                <button type="submit" disabled={loading} className="tn-btn-primary w-full py-3 text-sm">
                  <span>{loading ? 'Encrypting Dispatch...' : 'Send Reset Link'}</span>
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          ) : (
            <div className="space-y-5 py-3">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--color-green-border)] bg-[var(--color-green-muted)] text-[var(--color-green)]">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <StatusBadge tone="green">Encrypted Dispatch Sent</StatusBadge>
                  <h1 className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
                    Check your inbox
                  </h1>
                </div>
              </div>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                A zero-knowledge password recovery token has been issued for{' '}
                <strong className="text-[var(--text-primary)]">{email || 'your account'}</strong>{' '}
                (check backend server logs in development mode). Enter the token below to set a new password.
              </p>
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] px-3.5 py-2.5 text-xs text-[var(--color-error)]"
                >
                  {error}
                </div>
              )}
              {resetDone ? (
                <div className="rounded-xl border border-[var(--color-green-border)] bg-[var(--color-green-muted)] p-4 text-xs text-[var(--color-green)]">
                  Password reset complete. You may return to login now.
                </div>
              ) : (
                <form onSubmit={handleCompleteReset} className="space-y-3">
                  <input
                    type="text"
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Paste reset token"
                    className="tn-input text-xs"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 8 characters)"
                    className="tn-input text-xs"
                  />
                  <button type="submit" disabled={loading} className="tn-btn-primary text-xs">
                    {loading ? 'Updating Password...' : 'Confirm Password Reset'}
                  </button>
                </form>
              )}
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => setViewMode('form')} className="tn-btn-secondary">
                  Try another email
                </button>
                <Link to="/login" className="tn-btn-secondary">
                  Return to Login
                </Link>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-muted)]">
            <Link to="/login" className="hover:text-[var(--text-primary)]">
              ◀ Return to sign in
            </Link>
            <span className="tn-font-mono text-[11px]">TalkNotes Core v2.14 • Zero-Knowledge</span>
          </div>
        </GlassCard>

        {/* Right Session Protection Column */}
        <div className="lg:col-span-5 space-y-5">
          <GlassCard className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <span className="h-2 w-2 rounded-full bg-[var(--color-green)]" />
                Session Protection Agent
              </span>
              <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-2 py-0.5 tn-font-mono text-[10px] text-[var(--text-muted)]">
                NODE-09A ACTIVE
              </span>
            </div>

            <div className="flex h-12 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-4">
              {PROTECTION_BARS.map((bar, i) => (
                <span
                  key={i}
                  style={{ height: `${bar.h}%`, backgroundColor: bar.color, animationDelay: `${i * 0.08}s` }}
                  className="w-1.5 rounded-full tn-eq-bar"
                />
              ))}
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Resetting your credentials initiates end-to-end cryptographic revocation across active
              team endpoints:
            </p>

            <div className="space-y-2.5">
              <GlassCard secondary className="p-3 flex items-start gap-3">
                <Lock className="h-4 w-4 text-[var(--color-green)] mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Zero-Knowledge Credential Vault
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    AES-256 encrypted multi-speaker transcripts
                  </div>
                </div>
              </GlassCard>

              <GlassCard secondary className="p-3 flex items-start gap-3">
                <KeyRound className="h-4 w-4 text-[var(--color-purple)] mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    SSO Domain Match Enforced
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Authorized workspace domain validation
                  </div>
                </div>
              </GlassCard>

              <GlassCard secondary className="p-3 flex items-start gap-3">
                <MonitorX className="h-4 w-4 text-[var(--color-cyan)] mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Instant Session Termination
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Revokes all active meeting audio sessions
                  </div>
                </div>
              </GlassCard>
            </div>
          </GlassCard>

          <GlassCard className="p-5 space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--color-cyan)]">
                <Headphones className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Need IT Support?</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                  If firewalls intercept authorization dispatches, contact your IT support team at{' '}
                  <a href="mailto:auth@talknotes.ai" className="text-[var(--color-purple)] hover:underline">
                    auth@talknotes.ai
                  </a>
                  .
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs">
              <span className="tn-font-mono text-[11px] text-[var(--text-muted)]">
                SLA Response &lt; 5 mins
              </span>
              <a
                href="mailto:auth@talknotes.ai"
                className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)] hover:text-[var(--color-purple)]"
              >
                <span>Contact IT Support</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </GlassCard>
        </div>
      </motion.main>

      {/* Footer */}
      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4 text-[11px] text-[var(--text-muted)]">
        <div className="flex flex-wrap items-center gap-4">
          <span>© 2025 TalkNotes AI Inc.</span>
          <span className="inline-flex items-center gap-1 text-[var(--color-green)]">
            <CheckCircle2 className="h-3 w-3" /> SOC2 Type II Certified
          </span>
          <span>256-bit SSL Encrypted</span>
          <span>Privacy Policy</span>
        </div>
        <StatusBadge tone="green" dot>
          All Systems Operational
        </StatusBadge>
      </footer>
    </div>
  )
}
