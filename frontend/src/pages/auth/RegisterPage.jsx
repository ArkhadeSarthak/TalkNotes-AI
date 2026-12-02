import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Quote,
  RotateCcw,
  Sparkles,
  Star,
  User,
} from 'lucide-react'
import { GoogleIcon } from '../../components/auth/GoogleIcon'
import {
  cardGridStagger,
  errorBannerMotion,
  featureItem,
  formCardReveal,
  heroItem,
  heroStagger,
} from '../../components/auth/authMotion'
import { BrandLogo } from '../../components/common/BrandLogo'
import { GlassCard } from '../../components/common/GlassCard'
import { useAuth, useToast } from '../../hooks/useAppState'
import './registration.css'

const REGISTER_FEATURES = [
  {
    icon: Sparkles,
    title: '14-Day Full Access',
    description: 'Explore all features with your team for 14 days.',
  },
  {
    icon: CreditCard,
    title: 'No Credit Card Required',
    description: "Start free. Upgrade when you're ready.",
  },
  {
    icon: RotateCcw,
    title: 'Cancel Anytime',
    description: 'No commitments. Cancel your trial at any time.',
  },
]

function evaluatePassword(pw) {
  let score = 0
  if (pw.length >= 8) score += 1
  if (pw.length >= 12) score += 1
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score += 1
  if (/[^A-Za-z0-9]/.test(pw)) score += 1
  const labels = ['Too short', 'Weak', 'Fair', 'Good', 'Strong']
  const colors = [
    'text-[var(--text-muted)]',
    'text-[var(--color-error)]',
    'text-[var(--color-warning)]',
    'text-[var(--color-cyan)]',
    'text-[var(--color-green)]',
  ]
  return {
    score,
    label: pw ? labels[score] : '',
    colorClass: colors[score],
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
  const [showConfirm, setShowConfirm] = useState(false)
  const [agreed, setAgreed] = useState(true)
  const [touched, setTouched] = useState({})
  const [error, setError] = useState('')

  const strength = useMemo(() => evaluatePassword(password), [password])
  const passwordsMatch = Boolean(password && confirmPassword && password === confirmPassword)

  const nameError = touched.fullName && !fullName.trim() ? 'Full name is required.' : ''
  const emailError =
    touched.email && (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      ? 'Enter a valid work email.'
      : ''
  const passwordError =
    touched.password && password.length < 8 ? 'Minimum 8 characters required.' : ''
  const confirmError =
    touched.confirmPassword && confirmPassword && !passwordsMatch ? 'Passwords do not match.' : ''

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
    <div className="reg-page">
      {/* Left Hero / Trial Benefits Column (Full-bleed 50%) */}
      <motion.div
        variants={heroStagger}
        initial="hidden"
        animate="visible"
        className="reg-hero-panel"
      >
        <motion.div variants={heroItem}>
          <BrandLogo subtitle="Autonomous Meeting Intelligence" />
        </motion.div>

        <div className="reg-hero-content space-y-6">
          <div className="space-y-4">
            <motion.span variants={heroItem} className="reg-badge">
              <Sparkles className="h-3.5 w-3.5 text-[var(--color-purple)]" />
              14-Day Free Enterprise Trial
            </motion.span>

            <motion.h1 variants={heroItem} className="reg-title">
              Create your{' '}
              <span className="reg-title-gradient">
                workspace
              </span>
            </motion.h1>

            <motion.p variants={heroItem} className="max-w-xl text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
              Start your 14-day free trial. No credit card required. Cancel anytime.
            </motion.p>
          </div>

          <motion.div variants={cardGridStagger} className="space-y-3.5">
            {REGISTER_FEATURES.map((item) => {
              const Icon = item.icon
              return (
                <motion.div
                  key={item.title}
                  variants={featureItem}
                  whileHover={{ y: -3 }}
                  className="reg-feature-card"
                >
                  <div className="reg-feature-icon">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)] leading-snug">
                      {item.description}
                    </p>
                  </div>
                </motion.div>
              )
            })}
          </motion.div>
        </div>

        {/* Testimonial Card */}
        <motion.div variants={heroItem}>
          <GlassCard className="reg-testimonial-card space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--color-purple)]">
                <Quote className="h-4 w-4" />
              </div>
              <p className="text-xs italic leading-relaxed text-[var(--text-secondary)]">
                &ldquo;TalkNotes AI has transformed how our team captures and acts on conversations.&rdquo;
              </p>
            </div>
            <div className="flex items-center justify-between pl-11">
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">Mark Vance</div>
                <div className="text-[10px] text-[var(--text-muted)]">CTO at FinTech Global</div>
              </div>
              <div className="flex items-center gap-0.5 text-[#F5B86B]" aria-label="5 out of 5 stars">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="h-3.5 w-3.5 fill-current" />
                ))}
              </div>
            </div>
          </GlassCard>
        </motion.div>
      </motion.div>

      {/* Right Create Account Card (Full-bleed 50%) */}
      <motion.div
        variants={formCardReveal}
        initial="hidden"
        animate="visible"
        className="tn-auth-grid reg-form-panel"
      >
        <GlassCard accentTop className="reg-card p-6 sm:p-7 space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Create your account
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Start your 14-day free enterprise trial.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-3 pt-1">
            <AnimatePresence mode="wait">
              {error && (
                <motion.div
                  key={error}
                  {...errorBannerMotion}
                  role="alert"
                  className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] px-3.5 py-2 text-xs text-[var(--color-error)]"
                >
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            <div>
              <label htmlFor="reg-name" className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Full Name
              </label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="reg-name"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, fullName: true }))}
                  aria-invalid={Boolean(nameError)}
                  placeholder="Enter Your Full Name"
                  className="tn-input pl-10 py-2"
                />
              </div>
              {nameError && <p className="mt-1 text-[11px] text-[var(--color-error)]">{nameError}</p>}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Work Email
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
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
                  aria-invalid={Boolean(emailError)}
                  placeholder="name@company.com"
                  className="tn-input pl-10 py-2"
                />
              </div>
              {emailError && <p className="mt-1 text-[11px] text-[var(--color-error)]">{emailError}</p>}
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                  aria-invalid={Boolean(passwordError)}
                  placeholder="Create a strong password"
                  className="tn-input pl-10 pr-10 py-2"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-card-secondary)] hover:text-[var(--text-primary)]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {/* Segmented strength bar */}
              <div className="mt-2 flex items-center gap-2.5">
                <div className="grid flex-1 grid-cols-4 gap-1.5" aria-hidden="true">
                  {[1, 2, 3, 4].map((seg) => (
                    <div
                      key={seg}
                      className={`h-1 rounded-full transition-colors ${strength.score >= seg
                          ? seg === 1
                            ? 'bg-[var(--color-green)]'
                            : seg === 2
                              ? 'bg-[#84cc16]'
                              : seg === 3
                                ? 'bg-[var(--color-warning)]'
                                : 'bg-[var(--color-green)]'
                          : 'bg-[var(--bg-card-secondary)] border border-[var(--border-subtle)]'
                        }`}
                    />
                  ))}
                </div>
                {strength.label && (
                  <span className={`text-[11px] font-medium ${strength.colorClass}`}>
                    {strength.label}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                Use 8+ characters with a mix of letters, numbers &amp; symbols
              </p>
              {passwordError && <p className="mt-0.5 text-[11px] text-[var(--color-error)]">{passwordError}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="reg-confirm" className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Confirm Password
                </label>
                {passwordsMatch && (
                  <span className="text-[11px] font-medium text-[var(--color-green)]">
                    ✓ Match
                  </span>
                )}
              </div>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="reg-confirm"
                  name="confirmPassword"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, confirmPassword: true }))}
                  aria-invalid={Boolean(confirmError)}
                  placeholder="Re-enter your password"
                  className="tn-input pl-10 pr-16 py-2"
                />
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {passwordsMatch && (
                    <CheckCircle2 className="h-4 w-4 text-[var(--color-green)]" aria-hidden="true" />
                  )}
                  <button
                    type="button"
                    onClick={() => setShowConfirm((s) => !s)}
                    aria-pressed={showConfirm}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-card-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              {confirmError && <p className="mt-1 text-[11px] text-[var(--color-error)]">{confirmError}</p>}
            </div>

            <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)] cursor-pointer select-none pt-0.5">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--color-purple)]"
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
                .
              </span>
            </label>

            <motion.button
              type="submit"
              disabled={loading}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.985 }}
              className="tn-btn-primary w-full py-2.5 text-sm"
            >
              <span>{loading ? 'Provisioning Workspace...' : 'Create Account'}</span>
              <ArrowRight className="h-4 w-4" />
            </motion.button>
          </form>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
            <span className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
              Or continue with
            </span>
            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          {/* Google SSO Button */}
          <motion.button
            type="button"
            onClick={() =>
              addToast({
                title: 'Google Workspace SSO not configured',
                description: 'Create an account with your work email above.',
                tone: 'info',
              })
            }
            disabled={loading}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.985 }}
            className="reg-google-btn"
          >
            <GoogleIcon />
            <span>Sign up with Google</span>
          </motion.button>

          <p className="text-center text-xs text-[var(--text-secondary)] pt-0.5">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-[var(--color-purple)] hover:underline">
              Sign in
            </Link>
          </p>
        </GlassCard>
      </motion.div>
    </div>
  )
}
