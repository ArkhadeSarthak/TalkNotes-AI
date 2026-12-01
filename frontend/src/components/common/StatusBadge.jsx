const TONE_CLASSES = {
  green: 'bg-[var(--color-green-muted)] text-[var(--color-green)] border-[var(--color-green-border)]',
  purple: 'bg-[var(--color-purple-muted)] text-[var(--color-purple)] border-[var(--color-purple-border)]',
  cyan: 'bg-[var(--color-cyan-muted)] text-[var(--color-cyan)] border-[rgba(119,200,255,0.28)]',
  warning: 'bg-[var(--color-warning-muted)] text-[var(--color-warning)] border-[rgba(245,184,107,0.28)]',
  error: 'bg-[var(--color-error-muted)] text-[var(--color-error)] border-[var(--color-error-border)]',
  neutral: 'bg-[var(--bg-card-secondary)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
}

const DOT_COLORS = {
  green: 'bg-[var(--color-green)]',
  purple: 'bg-[var(--color-purple)]',
  cyan: 'bg-[var(--color-cyan)]',
  warning: 'bg-[var(--color-warning)]',
  error: 'bg-[var(--color-error)]',
  neutral: 'bg-[var(--text-muted)]',
}

export function StatusBadge({ children, tone = 'neutral', dot = false, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-tight ${
        TONE_CLASSES[tone] || TONE_CLASSES.neutral
      } ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${DOT_COLORS[tone] || DOT_COLORS.neutral}`} aria-hidden="true" />}
      {children}
    </span>
  )
}

