import { useState } from 'react'

export function SpeakerAvatar({
  initials = 'AM',
  name = 'Speaker',
  color = '#9177FF',
  src = null,
  size = 'md',
  className = '',
}) {
  const [failedSrc, setFailedSrc] = useState(null)

  const sizeClass =
    size === 'xs'
      ? 'h-6 w-6 text-[10px]'
      : size === 'sm'
      ? 'h-7 w-7 text-[11px]'
      : size === 'lg'
      ? 'h-12 w-12 text-sm'
      : 'h-8 w-8 text-xs'

  const showImage = Boolean(src) && failedSrc !== src

  if (showImage) {
    return (
      <img
        src={src}
        alt={name}
        title={name}
        onError={() => setFailedSrc(src)}
        style={{ borderColor: `${color}55` }}
        className={`inline-block shrink-0 rounded-full border object-cover select-none ${sizeClass} ${className}`}
      />
    )
  }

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
