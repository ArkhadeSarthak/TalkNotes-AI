import { GlassCard } from './GlassCard'

export function StatCard({
  label,
  value,
  subValue,
  icon,
  badge,
  footerLeft,
  footerRight,
  progress,
  accentColor = 'var(--color-purple)',
}) {
  return (
    <GlassCard hoverable className="p-4 flex flex-col justify-between gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {label}
        </span>
        {icon && (
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)]">
            {icon}
          </span>
        )}
      </div>

      <div className="flex items-baseline gap-2.5 flex-wrap">
        <span className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">{value}</span>
        {subValue && <span className="text-xs text-[var(--text-secondary)]">{subValue}</span>}
        {badge}
      </div>

      {typeof progress === 'number' && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-card-secondary)]">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%`, backgroundColor: accentColor }}
          />
        </div>
      )}

      {(footerLeft || footerRight) && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] pt-0.5">
          <span>{footerLeft}</span>
          <span>{footerRight}</span>
        </div>
      )}
    </GlassCard>
  )
}

