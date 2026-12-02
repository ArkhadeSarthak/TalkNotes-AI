import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Link2,
  Lock,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import {
  cardGridStagger,
  errorBannerMotion,
  featureItem,
  formCardReveal,
  heroItem,
  heroStagger,
  viewSwitchMotion,
} from '../../components/auth/authMotion'
import { BrandLogo } from '../../components/common/BrandLogo'
import { GlassCard } from '../../components/common/GlassCard'
import { authService } from '../../services/authService'
import { useToast } from '../../hooks/useAppState'
import './forget-password.css'

const SECURITY_CARDS = [
  {
    icon: ShieldCheck,
    title: 'End-to-End Encryption',
    description: 'Your data is encrypted in transit and at rest.',
  },
  {
    icon: Lock,
    title: 'Zero-Knowledge Vault',
    description: "We can't access your data. Ever.",
  },
  {
    icon: Clock,
    title: 'Instant Recovery',
    description: 'Secure link expires in 15 minutes.',
  },
]

function SecurityShieldVisual() {
  return (
    <div className="relative flex flex-col items-center justify-center py-2 select-none" aria-hidden="true">
      {/* Ambient radial halo */}
      <div className="fp-shield-halo absolute h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(139,112,255,0.34),transparent_70%)] blur-xl" />

      {/* Concentric rings + Shield SVG */}
      <div className="relative flex h-40 w-40 items-center justify-center">
        <div className="absolute inset-0 rounded-full border border-[var(--color-purple)]/20" />
        <div className="fp-orbit-ring absolute inset-4 rounded-full border border-dashed border-[var(--color-purple)]/30" />

        <svg viewBox="0 0 120 132" className="fp-shield-float relative h-32 w-28 drop-shadow-[0_12px_28px_rgba(124,96,255,0.45)]">
          <defs>
            <linearGradient id="tnShieldGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A78BFA" />
              <stop offset="50%" stopColor="#7C5CFF" />
              <stop offset="100%" stopColor="#3B2A85" />
            </linearGradient>
            <linearGradient id="tnShieldInner" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#261D57" />
              <stop offset="100%" stopColor="#12152B" />
            </linearGradient>
            <linearGradient id="tnLockGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C4B5FD" />
              <stop offset="100%" stopColor="#7C5CFF" />
            </linearGradient>
          </defs>
          {/* Outer shield */}
          <path
            d="M60 6L14 24V60C14 91.5 33.7 117.6 60 126C86.3 117.6 106 91.5 106 60V24L60 6Z"
            fill="url(#tnShieldGrad)"
          />
          {/* Inner shield */}
          <path
            d="M60 13L21 28.5V60C21 87.3 38 110.2 60 118C82 110.2 99 87.3 99 60V28.5L60 13Z"
            fill="url(#tnShieldInner)"
          />
          {/* Padlock shackle */}
          <path
            d="M47 56V47C47 39.8 52.8 34 60 34C67.2 34 73 39.8 73 47V56"
            fill="none"
            stroke="#C4B5FD"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          {/* Padlock body */}
          <rect x="41" y="54" width="38" height="30" rx="7" fill="url(#tnLockGrad)" />
          {/* Keyhole */}
          <circle cx="60" cy="66" r="3.8" fill="#12152B" />
          <path d="M58.3 68.5H61.7L62.5 76H57.5L58.3 68.5Z" fill="#12152B" />
        </svg>
      </div>

      {/* Password dots pill below shield */}
      <div className="relative -mt-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--color-purple-border)] bg-[var(--bg-card)]/90 px-4 py-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.4)]">
        {[0, 1, 2, 3, 4, 5].map((dot) => (
          <span
            key={dot}
            style={{ animationDelay: `${dot * 0.16}s` }}
            className="fp-dot h-1.5 w-1.5 rounded-full bg-[#C4B5FD]"
          />
        ))}
      </div>
    </div>
  )
}

export function ForgotPasswordPage() {
  const { addToast } = useToast()
  const [email, setEmail] = useState('')
  const [viewMode, setViewMode] = useState('form') // 'form' | 'sent'
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [resetDone, setResetDone] = useState(false)
  const [touched, setTouched] = useState(false)

  const emailError =
    touched && (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      ? 'Please enter a valid work email address.'
      : ''

  const handleSubmit = async (e) => {
    e.preventDefault()
    setTouched(true)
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

  const handleResend = async () => {
    if (!email) return
    setLoading(true)
    try {
      await authService.requestPasswordReset(email)
      addToast({
        title: 'Recovery link re-sent',
        description: `A fresh 15-minute token was sent to ${email}.`,
        tone: 'info',
      })
    } catch (err) {
      setError(err.message || 'Unable to resend reset link.')
    } finally {
      setLoading(false)
    }
  }

  const steps = [
    {
      num: '1. Email',
      icon: viewMode === 'sent' ? Check : Mail,
      state: viewMode === 'sent' ? 'done' : 'active',
    },
    {
      num: '2. Verify Link',
      icon: resetDone ? Check : Link2,
      state: resetDone ? 'done' : viewMode === 'sent' ? 'active' : 'upcoming',
    },
    {
      num: '3. New Password',
      icon: resetDone ? Check : Lock,
      state: resetDone ? 'done' : viewMode === 'sent' ? 'active' : 'upcoming',
    },
  ]
  return (
    <div className="fp-page">
      {/* Left Visual & Security Guarantees Column (Full-bleed 50%) */}
      <motion.div
        variants={heroStagger}
        initial="hidden"
        animate="visible"
        className="fp-hero-panel"
      >
        <motion.div variants={heroItem}>
          <BrandLogo subtitle="Autonomous Meeting Intelligence" />
        </motion.div>

        <div className="fp-hero-content space-y-6">
          <motion.div variants={heroItem}>
            <SecurityShieldVisual />
          </motion.div>

          <div className="space-y-3.5">
            <motion.span variants={heroItem} className="fp-badge">
              <Sparkles className="h-3.5 w-3.5 text-[var(--color-purple)]" />
              Secure. Fast. Reliable.
            </motion.span>

            <motion.h1 variants={heroItem} className="fp-title">
              Security you can{' '}
              <span className="fp-title-gradient">
                trust,
              </span>
              <br />
              access you can{' '}
              <span className="fp-title-gradient">
                count on
              </span>
            </motion.h1>

            <motion.p variants={heroItem} className="max-w-xl text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
              We use enterprise-grade security and encrypted workflows to protect your data and
              identity across all endpoints.
            </motion.p>
          </div>

          <motion.div variants={cardGridStagger} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {SECURITY_CARDS.map((card) => {
              const Icon = card.icon
              return (
                <motion.div key={card.title} variants={featureItem} whileHover={{ y: -3 }}>
                  <GlassCard className="fp-security-card h-full space-y-2">
                    <div className="fp-security-icon">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">{card.title}</div>
                    <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                      {card.description}
                    </p>
                  </GlassCard>
                </motion.div>
              )
            })}
          </motion.div>
        </div>

        <motion.p variants={heroItem} className="text-[11px] text-[var(--text-muted)]">
          © 2026 TalkNotes AI Inc.
        </motion.p>
      </motion.div>

      {/* Right Stepper + Reset Form Column (Full-bleed 50%) */}
      <motion.div
        variants={formCardReveal}
        initial="hidden"
        animate="visible"
        className="tn-auth-grid fp-form-panel"
      >
        <div className="flex w-full justify-end">
          <Link to="/login" className="tn-btn-secondary text-xs py-2 px-3.5 whitespace-nowrap">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to sign in</span>
          </Link>
        </div>

        <div className="fp-card-wrap space-y-4">
            {/* Top 3-Step Visual Stepper */}
            <div className="mx-auto flex max-w-sm items-center justify-between px-2 pb-2">
              {steps.map((step, idx) => {
                const Icon = step.icon
                const isActive = step.state === 'active'
                const isDone = step.state === 'done'
                return (
                  <div key={step.num} className="flex flex-1 items-center last:flex-none">
                    <div className="flex flex-col items-center gap-1.5">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-full border transition-all ${
                          isActive
                            ? 'border-[var(--color-purple)] bg-gradient-to-br from-[#8b70ff] to-[#6f52f4] text-white shadow-[0_0_20px_rgba(145,119,255,0.5)]'
                            : isDone
                            ? 'border-[var(--color-green-border)] bg-[var(--color-green-muted)] text-[var(--color-green)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <span
                        className={`text-[11px] font-medium whitespace-nowrap ${
                          isActive
                            ? 'text-[var(--text-primary)]'
                            : isDone
                            ? 'text-[var(--color-green)]'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {step.num}
                      </span>
                    </div>
                    {idx < steps.length - 1 && (
                      <div className="mx-2 mb-5 h-px flex-1 border-t border-dashed border-[var(--border-strong)]" />
                    )}
                  </div>
                )
              })}
            </div>

            {/* Reset Card with Top Floating Icon */}
            <div className="relative pt-5">
              <div className="absolute left-1/2 top-0 z-10 -translate-x-1/2">
                <motion.div
                  key={viewMode}
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.25 }}
                  className={`fp-floating-icon ${
                    viewMode === 'sent'
                      ? 'bg-[var(--color-green)] text-slate-950'
                      : 'bg-gradient-to-br from-[#8b70ff] to-[#6f52f4] text-white'
                  }`}
                >
                  {viewMode === 'sent' ? <CheckCircle2 className="h-5 w-5" /> : <Mail className="h-5 w-5" />}
                </motion.div>
              </div>

              <GlassCard accentTop className="fp-card px-6 pb-6 pt-9 sm:px-7 sm:pb-7 space-y-5">
                <AnimatePresence mode="wait">
                  {viewMode === 'form' ? (
                    <motion.div key="form" {...viewSwitchMotion} className="space-y-5">
                      <div className="text-center space-y-1.5">
                        <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                          Reset your password
                        </h2>
                        <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                          Enter your work email and we&apos;ll send you a secure reset link.
                        </p>
                      </div>

                      <form onSubmit={handleSubmit} noValidate className="space-y-4">
                        <AnimatePresence mode="wait">
                          {error && (
                            <motion.div
                              key={error}
                              {...errorBannerMotion}
                              role="alert"
                              className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] px-3.5 py-2.5 text-xs text-[var(--color-error)]"
                            >
                              {error}
                            </motion.div>
                          )}
                        </AnimatePresence>

                      <div>
                        <label
                          htmlFor="reset-email"
                          className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                        >
                          Work Email Address
                        </label>
                        <div className="relative">
                          <Mail
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                            aria-hidden="true"
                          />
                          <input
                            id="reset-email"
                            name="email"
                            type="email"
                            autoComplete="username"
                            spellCheck={false}
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            onBlur={() => setTouched(true)}
                            aria-invalid={Boolean(emailError)}
                            className="tn-input pl-10"
                            placeholder="name@company.com"
                          />
                        </div>
                        {emailError && <p className="mt-1.5 text-xs text-[var(--color-error)]">{emailError}</p>}
                      </div>

                      {/* Two Info Cards */}
                      <div className="space-y-2.5">
                        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)]/90 p-3 flex items-start gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--color-cyan)]/25 bg-[var(--color-cyan-muted)] text-[var(--color-cyan)]">
                            <ShieldCheck className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-[var(--text-primary)]">
                              Secure &amp; Encrypted
                            </div>
                            <p className="mt-0.5 text-[11px] text-[var(--text-muted)] leading-snug">
                              Your reset link will expire in 15 minutes for security reasons.
                            </p>
                          </div>
                        </div>

                        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)]/90 p-3 flex items-start gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--color-purple)]">
                            <Send className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-[var(--text-primary)]">
                              Check your inbox
                            </div>
                            <p className="mt-0.5 text-[11px] text-[var(--text-muted)] leading-snug">
                              Don&apos;t forget to check your spam or promotions folder.
                            </p>
                          </div>
                        </div>
                      </div>

                        <motion.button
                          type="submit"
                          disabled={loading}
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.985 }}
                          className="tn-btn-primary w-full py-3 text-sm"
                        >
                          <span>{loading ? 'Sending Reset Link...' : 'Send Reset Link'}</span>
                          <ArrowRight className="h-4 w-4" />
                        </motion.button>
                      </form>
                    </motion.div>
                  ) : (
                    <motion.div key="sent" {...viewSwitchMotion} className="space-y-4 text-center">
                      <div className="space-y-1.5">
                        <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                          Check your inbox
                        </h2>
                        <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                          We sent an encrypted recovery link to{' '}
                          <strong className="text-[var(--text-primary)]">{email}</strong>. It expires in{' '}
                          <span className="font-medium text-[var(--color-green)]">15 minutes</span>.
                        </p>
                      </div>

                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3.5 text-left text-xs text-[var(--text-secondary)] space-y-1.5">
                        <div className="flex justify-between gap-2">
                          <span>Verification Hash</span>
                          <span className="tn-font-mono text-[var(--text-primary)]">SHA256: 9f4c...b12e</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span>Active Sessions</span>
                          <span className="text-[var(--color-warning)]">Pending revocation upon reset</span>
                        </div>
                      </div>

                      {error && (
                        <div
                          role="alert"
                          className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] px-3.5 py-2.5 text-left text-xs text-[var(--color-error)]"
                        >
                          {error}
                        </div>
                      )}

                      {resetDone ? (
                        <div className="rounded-xl border border-[var(--color-green-border)] bg-[var(--color-green-muted)] p-3.5 text-xs text-[var(--color-green)]">
                          Password reset complete. You may return to sign in now.
                        </div>
                      ) : (
                        <form onSubmit={handleCompleteReset} className="space-y-2.5 text-left">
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
                          <button type="submit" disabled={loading} className="tn-btn-primary w-full text-xs">
                            {loading ? 'Updating Password...' : 'Confirm Password Reset'}
                          </button>
                        </form>
                      )}

                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                        <button type="button" onClick={handleResend} disabled={loading} className="tn-btn-secondary text-xs">
                          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                          <span>Resend link</span>
                        </button>
                        <button type="button" onClick={() => setViewMode('form')} className="tn-btn-secondary text-xs">
                          Try another email
                        </button>
                        <Link to="/login" className="tn-btn-primary text-xs">
                          <span>Return to Sign in</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </GlassCard>
            </div>
          </div>

        <p className="w-full text-right text-[11px] text-[var(--text-muted)]">
          SOC 2 Type II Certified • 256-bit SSL Encrypted
        </p>
      </motion.div>
    </div>
  )
}
