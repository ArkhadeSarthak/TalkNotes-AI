import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'

export function CopyButton({ text, label = 'Copy', className = '', iconOnly = false }) {
  const [status, setStatus] = useState('')
  const timerRef = useRef(null)

  useEffect(() => () => clearTimeout(timerRef.current), [])

  const handleCopy = async () => {
    if (!text) return
    clearTimeout(timerRef.current)
    try {
      await navigator.clipboard.writeText(text)
      setStatus('Copied')
    } catch {
      setStatus('Copy failed')
    }
    timerRef.current = setTimeout(() => setStatus(''), 2000)
  }

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={handleCopy}
        aria-label={iconOnly ? label : undefined}
        className={`inline-flex min-h-[28px] min-w-[28px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] ${className}`}
      >
        {status === 'Copied' ? (
          <Check className="h-3.5 w-3.5 text-[var(--color-green)]" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        {!iconOnly && <span>{status === 'Copied' ? 'Copied' : label}</span>}
      </button>
      <span className="visually-hidden" role="status" aria-live="polite">
        {status}
      </span>
    </span>
  )
}

