import { Play, ShieldCheck } from 'lucide-react'
import { StatusBadge } from '../common/StatusBadge'

export function DecisionCard({ decision, onJump }) {
  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4 space-y-2 hover:border-[var(--border-strong)] transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[var(--color-green)] shrink-0" />
          <span>{decision.title}</span>
        </h3>
        <StatusBadge tone={decision.badge.includes('Security') ? 'green' : 'neutral'}>
          {decision.badge}
        </StatusBadge>
      </div>

      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{decision.description}</p>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[var(--text-muted)]">
        <span className="italic">
          &ldquo;{decision.quote}&rdquo; — <strong className="not-italic text-[var(--text-primary)]">{decision.speaker}</strong>
        </span>
        {onJump && (
          <button
            type="button"
            onClick={() => onJump(decision.seconds)}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5 tn-font-mono text-[11px] text-[var(--color-purple)] hover:border-[var(--color-purple-border)]"
          >
            <Play className="h-2.5 w-2.5 fill-current" />
            <span>[{decision.timestamp}]</span>
          </button>
        )}
      </div>
    </div>
  )
}

