export function GlassCard({
  children,
  className = '',
  secondary = false,
  hoverable = false,
  accentTop = false,
  as: Component = 'div',
  ...props
}) {
  return (
    <Component
      className={`${secondary ? 'tn-card-secondary' : 'tn-card'} ${
        hoverable ? 'transition-all duration-200 hover:border-[var(--border-strong)] hover:-translate-y-0.5' : ''
      } ${
        accentTop
          ? 'relative overflow-hidden before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:bg-gradient-to-r before:from-transparent before:via-[#9177FF] before:to-transparent'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </Component>
  )
}

