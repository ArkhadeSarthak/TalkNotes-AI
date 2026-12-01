import { Sparkles, Zap } from 'lucide-react'
import { GlassCard } from '../common/GlassCard'
import { StatusBadge } from '../common/StatusBadge'

export function ExecutiveSummary({ meeting }) {
  return (
    <GlassCard className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--color-purple)]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-[var(--text-primary)]">
              AI-Generated Executive Summary
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Synthesized across Whisper v3 transcription, NLP entity extraction, and vocal inflection cues • Synthesized in 1.4s
            </p>
          </div>
        </div>
        <StatusBadge tone="neutral">
          <Zap className="h-3 w-3 text-[var(--color-purple)]" />
          High Impact
        </StatusBadge>
      </div>

      {meeting.summaryPoints?.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {meeting.summaryPoints.map((pt) => (
            <div
              key={pt.code}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3.5 space-y-1.5"
            >
              <div
                className={`tn-font-mono text-[10px] font-semibold tracking-wider ${
                  pt.code.includes('SEC') ? 'text-[var(--color-green)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {pt.code}
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{pt.text}</p>
            </div>
          ))}
        </div>
      )}

      <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)] border-t border-[var(--border-subtle)] pt-3.5">
        {meeting.executiveSummary}
      </p>

      {meeting.metrics?.inferenceLatency && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">Key Focus</div>
            <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">Inference Latency</div>
            <div className="mt-0.5 text-[11px] text-[var(--color-green)]">{meeting.metrics.inferenceLatency}</div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">Security Stance</div>
            <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
              {meeting.metrics.securityStance}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--color-cyan)]">Opt-in only storage</div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">Infrastructure Cost</div>
            <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
              {meeting.metrics.infraCost}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--color-cyan)]">H100 Burst Pool</div>
          </div>
        </div>
      )}
    </GlassCard>
  )
}

