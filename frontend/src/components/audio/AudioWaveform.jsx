import { useEffect, useMemo, useRef } from 'react'
import WaveSurfer from 'wavesurfer.js'

const DEFAULT_HEIGHTS = [
  24, 48, 32, 68, 42, 86, 54, 74, 38, 92, 62, 46, 78, 56, 36, 84, 72, 40, 64, 94, 58, 44, 76, 52,
  34, 80, 66, 48, 70, 88, 50, 38, 72, 60, 42, 82, 54, 46, 68, 30, 58, 74, 44, 28,
]

const SPEAKER_COLORS = ['#9177FF', '#77C8FF', '#45D6AD', '#CBD5E1', '#F5B86B']

export function AudioWaveform({
  audioUrl = null,
  progress = 0.32,
  onSeek,
  isPlaying = false,
  barCount = 44,
  height = 56,
  compact = false,
  speakers = [],
}) {
  const wsContainerRef = useRef(null)
  const wsRef = useRef(null)

  // If a real audio Blob/URL is provided, attach WaveSurfer.js
  useEffect(() => {
    if (!audioUrl || !wsContainerRef.current) return
    const ws = WaveSurfer.create({
      container: wsContainerRef.current,
      waveColor: 'rgba(145, 119, 255, 0.38)',
      progressColor: '#9177FF',
      cursorColor: '#F4F5FF',
      barWidth: 3,
      barGap: 3,
      barRadius: 3,
      height,
      url: audioUrl,
    })
    ws.on('interaction', (newTime) => {
      const dur = ws.getDuration()
      if (dur && onSeek) onSeek(newTime / dur)
    })
    wsRef.current = ws
    return () => {
      ws.destroy()
      wsRef.current = null
    }
  }, [audioUrl, height, onSeek])

  useEffect(() => {
    if (!wsRef.current) return
    if (isPlaying && !wsRef.current.isPlaying()) {
      wsRef.current.play().catch(() => {})
    } else if (!isPlaying && wsRef.current.isPlaying()) {
      wsRef.current.pause()
    }
  }, [isPlaying])

  const bars = useMemo(() => {
    const palette = speakers.length ? speakers.map((s) => s.color) : SPEAKER_COLORS
    return Array.from({ length: barCount }, (_, i) => {
      const baseH = DEFAULT_HEIGHTS[i % DEFAULT_HEIGHTS.length]
      const segmentIndex = Math.min(palette.length - 1, Math.floor((i / barCount) * palette.length))
      return {
        id: i,
        pct: baseH,
        color: palette[segmentIndex],
      }
    })
  }, [barCount, speakers])

  if (audioUrl) {
    return (
      <div
        ref={wsContainerRef}
        className="w-full cursor-pointer rounded-xl bg-[var(--bg-card-secondary)] px-3 py-2 border border-[var(--border-subtle)]"
        aria-label="Interactive audio waveform"
      />
    )
  }

  const handleClick = (e) => {
    if (!onSeek) return
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
    onSeek(ratio)
  }

  const handleKeyDown = (e) => {
    if (!onSeek) return
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      onSeek(Math.min(1, progress + 0.05))
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      onSeek(Math.max(0, progress - 0.05))
    }
  }

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Audio playback progress waveform"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      style={{ height: `${height}px` }}
      className="relative flex w-full cursor-pointer items-center gap-[3px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-3 py-2 select-none overflow-hidden"
    >
      {bars.map((bar, idx) => {
        const ratio = idx / bars.length
        const isPast = ratio <= progress
        return (
          <span
            key={bar.id}
            style={{
              height: `${compact ? Math.max(20, bar.pct * 0.8) : bar.pct}%`,
              backgroundColor: bar.color,
              opacity: isPast ? 1 : 0.34,
            }}
            className={`flex-1 rounded-full transition-opacity duration-150 ${
              isPlaying && isPast ? 'tn-eq-bar' : ''
            }`}
          />
        )
      })}
      <div
        style={{ left: `calc(${Math.min(99, Math.max(1, progress * 100))}% - 1px)` }}
        className="pointer-events-none absolute inset-y-1.5 w-[2px] rounded-full bg-[var(--text-primary)] shadow-[0_0_8px_rgba(255,255,255,0.75)]"
      />
    </div>
  )
}

