export function SelectField({
  icon: Icon = null,
  wrapperClassName = '',
  className = '',
  size = 'md',
  children,
  ...props
}) {
  const sizeClass =
    size === 'sm'
      ? 'py-1.5 text-xs'
      : 'py-2 text-xs sm:text-[13px]'

  const iconPad = Icon ? 'pl-8' : ''

  return (
    <div className={`relative inline-flex items-center ${wrapperClassName}`}>
      {Icon && (
        <Icon
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 z-10 h-3.5 w-3.5 text-[var(--color-purple)]"
        />
      )}
      <select
        className={`tn-select w-full ${sizeClass} ${iconPad} ${className}`}
        {...props}
      >
        {children}
      </select>
    </div>
  )
}

