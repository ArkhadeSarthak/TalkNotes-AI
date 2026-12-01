import { useEffect, useState } from 'react'
import { Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react'
import { formatTime } from '../../utils/time'
import { AudioWaveform } from './AudioWaveform'

const SPEEDS = ['1.0x', '1.25x', '1.5x']

export function AudioPlayer({
  durationSeconds = 2712,
  currentSeconds: controlledSeconds,
  onTimeChange,
  speakers = [],
  audioUrl = null,
  activeSpeakerHint,
}) {
  const [internalSeconds, setInternalSeconds] = useState(875) // 14:35 default like screenshot
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState('1.25x')
  const [muted, setMuted] = useState(false)

  const currentSeconds = controlledSeconds ?? internalSeconds

  const updateSeconds = (next) => {
    const clamped = Math.max(0, Math.min(durationSeconds, next))
    if (onTimeChange) onTimeChange(clamped)
    else setInternalSeconds(clamped)
  }

  useEffect(() => {
    if (!isPlaying) return
    const mult = parseFloat(speed)
    const id = setInterval(() => {
      updateSeconds(currentSeconds + mult)
    }, 1000)
    return () => clearInterval(id)
  })

  const progress = durationSeconds > 0 ? currentSeconds / durationSeconds : 0

  return (
    <div className="tn-card p-3.5 sm:p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left playback controls */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => updateSeconds(currentSeconds - 10)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="Rewind 10 seconds"
            title="Rewind 10s"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-purple)] text-white shadow-[0_0_16px_rgba(145,119,255,0.45)] hover:bg-[var(--color-purple-hover)] transition-colors"
            aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
          >
            {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => updateSeconds(currentSeconds + 10)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="Forward 10 seconds"
            title="Forward 10s"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>

          <span className="ml-1 tn-font-mono text-xs font-medium text-[var(--text-primary)]">
            {formatTime(currentSeconds)}{' '}
            <span className="text-[var(--text-muted)]">/ {formatTime(durationSeconds)}</span>
          </span>

          {activeSpeakerHint && (
            <span className="hidden xl:inline-flex items-center rounded-md bg-[var(--bg-card-secondary)] border border-[var(--border-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
              {activeSpeakerHint}
            </span>
          )}
        </div>

        {/* Center speaker legend */}
        {speakers.length > 0 && (
          <div className="hidden md:flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
            {speakers.slice(0, 4).map((sp) => (
              <span key={sp.id} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: sp.color }} />
                <span>{sp.shortName}</span>
              </span>
            ))}
          </div>
        )}

        {/* Right speed & volume */}
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline text-[11px] text-[var(--text-muted)]">Speed:</span>
          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-0.5">
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeed(sp)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  speed === sp
                    ? 'bg-[var(--color-purple)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {sp}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <AudioWaveform
        audioUrl={audioUrl}
        progress={progress}
        isPlaying={isPlaying}
        speakers={speakers}
        onSeek={(ratio) => updateSeconds(Math.round(ratio * durationSeconds))}
      />
    </div>
  )
}
