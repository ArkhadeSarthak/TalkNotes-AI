import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  AudioLines,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  Wand2,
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
import './login.css'

const LOGIN_FEATURES = [
  {
    icon: AudioLines,
    title: '99.9% Accurate Transcription',
    description: 'Industry-leading accuracy across multiple speakers and accents.',
  },
  {
    icon: ShieldCheck,
    title: 'Enterprise-Grade Security',
    description: 'SOC 2 Type II certified with end-to-end encryption and zero-retention by default.',
  },
  {
    icon: Sparkles,
    title: 'Actionable Insights',
    description: 'AI-powered summaries, decisions, and custom action items.',
  },
  {
    icon: Layers,
    title: 'Works Where You Work',
    description: 'Seamless integrations with Slack, Jira, Google Workspace and more.',
  },
]

const TRUSTED_COMPANIES = ['FINTECH', 'Globex', 'Acme Corp', 'PULSE']

export function LoginPage() {
  const navigate = useNavigate()
  const { login, loginWithSSO, loading } = useAuth()
  const { addToast } = useToast()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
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

  const fillDemoCredentials = () => {
    setEmail('alex.morgan@company.com')
    setPassword('TalkNotes#2026!')
    setTouched({})
    setFormError('')
    addToast({
      title: 'Demo credentials filled',
      description: 'Click Sign In to explore the workspace.',
      tone: 'info',
      duration: 2200,
    })
  }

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
    <div className="login-page">
      {/* Left Hero / Features Column (Full-bleed 50%) */}
      <motion.div
        variants={heroStagger}
        initial="hidden"
        animate="visible"
        className="login-hero-panel"
      >
        <motion.div variants={heroItem}>
          <BrandLogo subtitle="Autonomous Meeting Intelligence" />
        </motion.div>

        <div className="login-hero-content space-y-6">
          <div className="space-y-4">
            <motion.span variants={heroItem} className="login-badge">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-purple)]" />
              Trusted by forward-thinking teams
            </motion.span>

            <motion.h1 variants={heroItem} className="login-title">
              Turn conversations into{' '}
              <span className="login-title-gradient">
                actionable intelligence
              </span>
            </motion.h1>

            <motion.p variants={heroItem} className="max-w-xl text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
              TalkNotes AI captures, transcribes, and analyzes meetings in real-time so your team
              can focus on what matters.
            </motion.p>
          </div>

          <motion.div variants={cardGridStagger} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {LOGIN_FEATURES.map((item) => {
              const Icon = item.icon
              return (
                <motion.div
                  key={item.title}
                  variants={featureItem}
                  whileHover={{ y: -3 }}
                  className="login-feature-card"
                >
                  <div className="login-feature-icon">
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

        {/* Trusted Companies Card */}
        <motion.div variants={heroItem}>
          <GlassCard className="login-trusted-card space-y-2.5">
            <p className="text-[11px] text-[var(--text-muted)]">
              <strong className="text-[var(--text-primary)]">1,200+</strong> companies trust TalkNotes AI
            </p>
            <div className="flex flex-wrap items-center justify-between gap-5 text-xs font-semibold tracking-wide text-[var(--text-secondary)]">
              {TRUSTED_COMPANIES.map((company) => (
                <span key={company} className="opacity-85">
                  {company}
                </span>
              ))}
            </div>
          </GlassCard>
        </motion.div>
      </motion.div>

      {/* Right Login Form Column (Full-bleed 50%) */}
      <motion.div
        variants={formCardReveal}
        initial="hidden"
        animate="visible"
        className="tn-auth-grid login-form-panel"
      >
        <div className="login-card-wrap space-y-4">
          <GlassCard accentTop className="login-card p-6 sm:p-7 space-y-4">


            <div className="text-center space-y-1.5 -mt-1">
              <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                Welcome back
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Sign in to access your meeting intelligence.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-3.5 pt-1">
              <AnimatePresence mode="wait">
                {formError && (
                  <motion.div
                    key={formError}
                    {...errorBannerMotion}
                    role="alert"
                    className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] px-3.5 py-2.5 text-xs text-[var(--color-error)]"
                  >
                    {formError}
                  </motion.div>
                )}
              </AnimatePresence>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="login-email"
                    className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
                  >
                    Work Email
                  </label>
                  <button
                    type="button"
                    onClick={fillDemoCredentials}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-purple)] hover:underline"
                  >
                    <Wand2 className="h-3 w-3" />
                    <span>Use demo account</span>
                  </button>
                </div>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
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
                    placeholder="name@company.com"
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
                  className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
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
                    placeholder="Enter your password"
                    className="tn-input pl-10 pr-10"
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
                    className="h-4 w-4 rounded border-[var(--border-strong)] bg-[var(--bg-input)] accent-[var(--color-purple)]"
                  />
                  <span>Remember me</span>
                </label>

                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-[var(--color-purple)] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>

              <motion.button
                type="submit"
                disabled={loading}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.985 }}
                className="tn-btn-primary w-full py-2.5 text-sm"
              >
                <span>{loading ? 'Signing In...' : 'Sign In'}</span>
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
              onClick={() => handleSSO('google')}
              disabled={loading}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.985 }}
              className="login-google-btn"
            >
              <GoogleIcon />
              <span>Continue with Google</span>
            </motion.button>

            <p className="flex items-center justify-center gap-1.5 pt-1 text-[10px] text-[var(--text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-green)]" />
              <span>Enterprise-grade security • SOC 2 Type II • 256-bit Encryption</span>
            </p>
          </GlassCard>

          <p className="text-center text-xs text-[var(--text-secondary)]">
            New to TalkNotes AI?{' '}
            <Link to="/register" className="font-semibold text-[var(--color-purple)] hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </motion.div>
    </div>
  )
}
