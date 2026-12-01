import { Play } from 'lucide-react'
import { CopyButton } from '../common/CopyButton'
import { SpeakerAvatar } from '../common/SpeakerAvatar'

export function TranscriptMessage({ item, speaker, isActive, onJump }) {
  const sp = speaker || {
    name: 'Speaker',
    role: 'Participant',
    initials: 'SP',
    color: '#9177FF',
  }

  return (
    <div
      className={`rounded-xl border p-4 transition-colors ${
        isActive
          ? 'border-[var(--color-purple-border)] bg-[var(--color-purple-muted)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] hover:border-[var(--border-strong)]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2.5">
          <SpeakerAvatar initials={sp.initials} name={sp.name} color={sp.color} size="sm" />
          <div>
            <span className="text-xs font-semibold text-[var(--text-primary)]">{sp.name}</span>
            <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">({sp.role})</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="tn-font-mono text-[10px] text-[var(--color-green)]">
            {item.confidence}% conf
          </span>
          <button
            type="button"
            onClick={() => onJump?.(item.seconds)}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5 tn-font-mono text-[11px] text-[var(--color-purple)] hover:border-[var(--color-purple-border)]"
            title="Jump audio to timestamp"
          >
            <Play className="h-2.5 w-2.5 fill-current" />
            <span>{item.timestamp}</span>
          </button>
          <CopyButton text={`[${item.timestamp}] ${sp.name}: ${item.text}`} iconOnly label="Copy transcript segment" />
        </div>
      </div>

      <p
        style={{ lineHeight: 'var(--transcript-leading)' }}
        className="text-xs sm:text-sm text-[var(--text-secondary)]"
      >
        {item.text}
      </p>
    </div>
  )
}

