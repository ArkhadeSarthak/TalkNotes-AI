import { useEffect, useRef, useState } from 'react'
import { Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react'
import { formatTime } from '../../utils/time'
import { AudioWaveform } from './AudioWaveform'

const SPEEDS = ['1.0x', '1.25x', '1.5x']

export function AudioPlayer({
  durationSeconds = 0,
  currentSeconds: controlledSeconds,
  onTimeChange,
  speakers = [],
  audioUrl = null,
  activeSpeakerHint,
  onAudioError,
}) {
  const [internalSeconds, setInternalSeconds] = useState(0)
  const [mediaDuration, setMediaDuration] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState('1.0x')
  const [muted, setMuted] = useState(false)

  const audioRef = useRef(null)
  const lastReportedTimeRef = useRef(0)
  const pendingSeekRef = useRef(null)

  const effectiveDuration = mediaDuration > 0 ? mediaDuration : durationSeconds
  const currentSeconds = controlledSeconds ?? internalSeconds

  const publishSeconds = (next) => {
    const maxSec = effectiveDuration > 0 ? effectiveDuration : next
    const clamped = Math.max(0, Math.min(maxSec, next))
    lastReportedTimeRef.current = clamped
    if (onTimeChange) onTimeChange(clamped)
    else setInternalSeconds(clamped)
    return clamped
  }

  const seekTo = (next) => {
    const clamped = publishSeconds(next)
    if (audioRef.current && audioUrl) {
      if (Number.isFinite(audioRef.current.duration) && audioRef.current.readyState >= 1) {
        audioRef.current.currentTime = clamped
      } else {
        pendingSeekRef.current = clamped
      }
    }
  }

  // Apply playback speed & mute settings directly to <audio>
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.playbackRate = parseFloat(speed) || 1.0
    audio.muted = muted
  }, [speed, muted, audioUrl])

  // Apply external seeks (e.g., clicking a transcript segment timestamp)
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !audioUrl || controlledSeconds == null) return
    if (Math.abs(controlledSeconds - lastReportedTimeRef.current) > 0.75) {
      lastReportedTimeRef.current = controlledSeconds
      if (audio.readyState >= 1) {
        audio.currentTime = Math.max(0, controlledSeconds)
      } else {
        pendingSeekRef.current = Math.max(0, controlledSeconds)
      }
    }
  }, [controlledSeconds, audioUrl])

  // Fallback timer only when no audio stream is loaded yet
  useEffect(() => {
    if (audioUrl || !isPlaying || effectiveDuration <= 0) return undefined
    const mult = parseFloat(speed) || 1.0
    const timer = window.setInterval(() => {
      const next = lastReportedTimeRef.current + mult
      if (next >= effectiveDuration) {
        publishSeconds(effectiveDuration)
        setIsPlaying(false)
      } else {
        publishSeconds(next)
      }
    }, 1000)
    return () => window.clearInterval(timer)
  })

  const togglePlay = async () => {
    const audio = audioRef.current
    if (!audio || !audioUrl) {
      setIsPlaying((p) => !p)
      return
    }
    if (isPlaying) {
      audio.pause()
      setIsPlaying(false)
      return
    }
    try {
      audio.playbackRate = parseFloat(speed) || 1.0
      audio.muted = muted
      await audio.play()
      setIsPlaying(true)
    } catch {
      setIsPlaying(false)
    }
  }

  const progress = effectiveDuration > 0 ? currentSeconds / effectiveDuration : 0

  return (
    <div className="tn-card p-3.5 sm:p-4 flex flex-col gap-3">
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="none"
          className="hidden"
          onLoadedMetadata={(e) => {
            const audio = e.currentTarget
            if (Number.isFinite(audio.duration) && audio.duration > 0) {
              setMediaDuration(audio.duration)
            }
            const targetSeek = pendingSeekRef.current ?? currentSeconds
            pendingSeekRef.current = null
            if (targetSeek > 0) {
              audio.currentTime = targetSeek
            }
          }}
          onTimeUpdate={(e) => {
            publishSeconds(e.currentTarget.currentTime)
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
          onError={() => {
            setIsPlaying(false)
            onAudioError?.()
          }}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left playback controls */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => seekTo(currentSeconds - 10)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="Rewind 10 seconds"
            title="Rewind 10s"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-purple)] text-white shadow-[0_0_16px_rgba(145,119,255,0.45)] hover:bg-[var(--color-purple-hover)] transition-colors"
            aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
          >
            {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => seekTo(currentSeconds + 10)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="Forward 10 seconds"
            title="Forward 10s"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>

          <span className="ml-1 tn-font-mono text-xs font-medium text-[var(--text-primary)]">
            {formatTime(currentSeconds)}{' '}
            <span className="text-[var(--text-muted)]">/ {formatTime(effectiveDuration)}</span>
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
        audioUrl={null}
        progress={progress}
        isPlaying={isPlaying}
        speakers={speakers}
        onSeek={(ratio) => seekTo(ratio * effectiveDuration)}
      />
    </div>
  )
}
