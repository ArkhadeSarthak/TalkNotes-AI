import { AlertTriangle, Check, Clock, ListChecks, Zap } from 'lucide-react'
import { StatusBadge } from '../common/StatusBadge'

function StageIcon({ status }) {
  if (status === 'completed') {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--color-green-border)] bg-[var(--color-green-muted)] text-[var(--color-green)]">
        <Check className="h-3.5 w-3.5" />
      </span>
    )
  }
  if (status === 'processing') {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-purple)] text-white shadow-[0_0_16px_rgba(145,119,255,0.5)]">
        <Zap className="h-3.5 w-3.5" />
      </span>
    )
  }
  if (status === 'failed') {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--color-error-border)] bg-[var(--color-error-muted)] text-[var(--color-error)]">
        <AlertTriangle className="h-3.5 w-3.5" />
      </span>
    )
  }
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-muted)]">
      <Clock className="h-3.5 w-3.5" />
    </span>
  )
}

export function ProcessingPipeline({
  stages,
  overallProgress,
  estimatedRemaining,
  onFastForward,
  onRetryFailed,
  onOpenWorkspace,
}) {
  const hasFailed = stages.some((s) => s.status === 'failed')
  const isAllDone = stages.every((s) => s.status === 'completed')

  return (
    <div className="tn-card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Synthesis Pipeline</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Continuous neural streaming &amp; verification
          </p>
        </div>
        <div className="text-right">
          <span className="tn-font-mono text-sm font-bold text-[var(--text-primary)]">
            {overallProgress}%
          </span>
          <span className="ml-2 text-xs text-[var(--text-muted)]">
            {hasFailed ? 'Pipeline halted' : isAllDone ? 'Completed' : estimatedRemaining}
          </span>
        </div>
      </div>

      {/* Overall progress bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-card-secondary)]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            hasFailed
              ? 'bg-[var(--color-error)]'
              : 'bg-gradient-to-r from-[#9177FF] via-[#77C8FF] to-[#45D6AD]'
          }`}
          style={{ width: `${overallProgress}%` }}
        />
      </div>

      {/* Stage list */}
      <div className="space-y-2.5">
        {stages.map((stage) => {
          const isProcessing = stage.status === 'processing'
          const isFailed = stage.status === 'failed'
          const isCompleted = stage.status === 'completed'

          return (
            <div
              key={stage.id}
              className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition-all ${
                isProcessing
                  ? 'border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] shadow-[0_0_20px_rgba(145,119,255,0.12)]'
                  : isFailed
                  ? 'border-[var(--color-error-border)] bg-[var(--color-error-muted)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)]'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <StageIcon status={stage.status} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                      {stage.title}
                    </span>
                    {isCompleted && (
                      <span className="text-[11px] font-medium text-[var(--color-green)]">
                        Completed
                      </span>
                    )}
                    {isProcessing && <StatusBadge tone="purple">In Progress</StatusBadge>}
                    {isFailed && <StatusBadge tone="error">Failed</StatusBadge>}
                    {stage.status === 'pending' && (
                      <span className="text-[11px] text-[var(--text-muted)]">Queued</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {stage.status === 'pending'
                      ? stage.queuedDetail
                      : isFailed
                      ? 'Acoustic SNR dropped below diarization threshold — retry stage'
                      : stage.detail}
                  </p>
                </div>
              </div>

              <span className="tn-font-mono text-xs font-semibold text-[var(--text-secondary)] shrink-0">
                {stage.progress}%
              </span>
            </div>
          )
        })}
      </div>

      {/* Bottom Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {hasFailed ? (
          <button type="button" onClick={onRetryFailed} className="tn-btn-primary text-xs">
            Retry Failed Stage
          </button>
        ) : isAllDone ? (
          <button type="button" onClick={onOpenWorkspace} className="tn-btn-primary text-xs">
            <ListChecks className="h-3.5 w-3.5" />
            <span>Open Synthesized Meeting Workspace →</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onFastForward}
            className="text-xs font-medium text-[var(--color-green)] hover:underline"
          >
            Fast-forward pipeline to completed state →
          </button>
        )}

        <span className="text-[11px] text-[var(--text-muted)]">
          Interactive frontend pipeline simulation
        </span>
      </div>
    </div>
  )
}

