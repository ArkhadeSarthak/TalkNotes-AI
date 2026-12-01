export function SpeakerAvatar({
  initials = 'AM',
  name = 'Speaker',
  color = '#9177FF',
  size = 'md',
  className = '',
}) {
  const sizeClass =
    size === 'xs'
      ? 'h-6 w-6 text-[10px]'
      : size === 'sm'
      ? 'h-7 w-7 text-[11px]'
      : size === 'lg'
      ? 'h-12 w-12 text-sm'
      : 'h-8 w-8 text-xs'

  return (
    <span
      title={name}
      aria-label={name}
      style={{
        backgroundColor: `${color}22`,
        color,
        borderColor: `${color}55`,
      }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full border font-semibold tracking-tight select-none ${sizeClass} ${className}`}
    >
      {initials}
    </span>
  )
}

