import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Calendar, CheckCircle2, Clock, Sparkles, Users } from 'lucide-react'
import { GlassCard } from '../common/GlassCard'
import { SpeakerAvatar } from '../common/SpeakerAvatar'
import { StatusBadge } from '../common/StatusBadge'

export function MeetingCard({ meeting, expanded = false }) {
  const navigate = useNavigate()
  const boxTitle = meeting.highlightBoxTitle || 'AI EXECUTIVE SYNTHESIS'
  const actionCount = meeting.actionItems?.length || (meeting.id === 'rec_8f99d10' ? 6 : 3)
  const workspacePath = `/meetings/${meeting.id}`

  return (
    <GlassCard
      hoverable
      role="link"
      tabIndex={0}
      aria-label={`Open ${meeting.title} workspace`}
      onClick={() => navigate(workspacePath)}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          navigate(workspacePath)
        }
      }}
      className="group p-4 sm:p-5 space-y-3.5 cursor-pointer"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">{meeting.title}</h3>
            <StatusBadge tone="green" dot>
              {meeting.status}
            </StatusBadge>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              {meeting.relativeDate}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {meeting.shortDuration}
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" />
              {meeting.speakers.length} speakers
              {expanded && ` (${meeting.speakers.map((s) => s.shortName.replace('.', '')).join(', ')})`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {expanded || meeting.id === 'rec_7c21a04' ? (
            <Link
              to={`/assistant?meeting=${meeting.id}`}
              onClick={(e) => e.stopPropagation()}
              className="tn-btn-secondary text-xs py-1.5 px-2.5"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--color-purple)]" />
              <span>Ask AI</span>
            </Link>
          ) : null}
          <Link
            to={workspacePath}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Open ${meeting.title} workspace`}
            title="Open Workspace"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)] transition-all group-hover:border-[var(--color-purple-border)] group-hover:text-[var(--color-purple)]"
          >
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>

      {/* Summary Box */}
      {meeting.dashboardBullets?.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3.5 space-y-2">
          <div className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)] flex items-center gap-1.5">
            <Sparkles className="h-3 w-3 text-[var(--color-purple)]" />
            <span>{boxTitle}</span>
          </div>
          {expanded && meeting.dashboardBullets.length > 1 ? (
            <ol className="space-y-1 text-xs text-[var(--text-secondary)] list-decimal pl-4 leading-relaxed">
              {meeting.dashboardBullets.map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {meeting.dashboardBullets[0]}
            </p>
          )}
        </div>
      )}

      {/* Footer Tags & Speakers */}
      {meeting.tags?.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {meeting.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]"
              >
                {tag}
              </span>
            ))}
            {meeting.sprintPoints ? (
              <span className="ml-1 text-[11px] text-[var(--text-muted)]">
                Sprint Points: <strong className="text-[var(--text-primary)]">{meeting.sprintPoints}</strong>
              </span>
            ) : (
              <span className="ml-1 inline-flex items-center gap-1 text-[11px] text-[var(--color-green)]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {actionCount} action items logged
              </span>
            )}
          </div>

          {expanded && (
            <div className="flex items-center -space-x-2">
              {meeting.speakers.slice(0, 3).map((sp) => (
                <SpeakerAvatar
                  key={sp.id}
                  initials={sp.initials}
                  name={sp.name}
                  color={sp.color}
                  size="xs"
                  className="ring-2 ring-[var(--bg-card)]"
                />
              ))}
              {meeting.speakers.length > 3 && (
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[10px] font-semibold text-[var(--text-secondary)] ring-2 ring-[var(--bg-card)]">
                  +{meeting.speakers.length - 3}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </GlassCard>
  )
}

