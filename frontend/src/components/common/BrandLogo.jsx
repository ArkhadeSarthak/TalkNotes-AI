import { AudioLines } from 'lucide-react'

export function BrandLogo({ subtitle = 'Turn Conversations Into Action', compact = false, badge = 'AI' }) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--color-purple-border)] bg-[radial-gradient(circle_at_30%_20%,rgba(145,119,255,0.42),rgba(17,22,42,0.95))] shadow-[0_0_20px_rgba(145,119,255,0.3)]"
        aria-hidden="true"
      >
        <AudioLines className="h-5 w-5 text-[#B4A4FF]" strokeWidth={2.2} />
      </div>
      {!compact && (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-base font-bold tracking-tight text-[var(--text-primary)]">
              TalkNotes
            </span>
            {badge && (
              <span className="rounded-md bg-[var(--color-purple-muted)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-purple)] border border-[var(--color-purple-border)]">
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="truncate text-[11px] text-[var(--text-muted)] mt-0.5">{subtitle}</p>
          )}
        </div>
      )}
    </div>
  )
}

