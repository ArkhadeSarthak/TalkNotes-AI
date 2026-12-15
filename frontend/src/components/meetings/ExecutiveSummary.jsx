import { useEffect, useRef, useState } from 'react'
import { Sparkles, Square, Volume2, Zap } from 'lucide-react'
import { GlassCard } from '../common/GlassCard'
import { SelectField } from '../common/SelectField'
import { StatusBadge } from '../common/StatusBadge'
import { useToast } from '../../hooks/useAppState'
import { meetingsService } from '../../services/meetingsService'
import { voiceService } from '../../services/voiceService'

const FALLBACK_VOICES = [
  { voice_id: '3945925b-9143-4b7d-9ab5-cc4878001106', name: 'Max (Sonic 3.6)' },
  { voice_id: '87bc56aa-ab01-4baa-9071-77d497064686', name: 'Jordan' },
  { voice_id: '16a4052e-1f11-47ac-95f5-9330bee062f9', name: 'Courtney' },
  { voice_id: '81cd8d19-45e7-47b2-ad0e-bcd94f557ad0', name: 'Pippa' },
]

export function ExecutiveSummary({ meeting }) {
  const { addToast } = useToast()
  const [voiceId, setVoiceId] = useState('3945925b-9143-4b7d-9ab5-cc4878001106')
  const [voices, setVoices] = useState(FALLBACK_VOICES)
  const [speaking, setSpeaking] = useState(false)
  const [loadingAudio, setLoadingAudio] = useState(false)
  const audioRef = useRef(null)

  useEffect(() => {
    let active = true
    meetingsService
      .listSummaryVoices()
      .then((res) => {
        if (!active) return
        if (res?.voices?.length) setVoices(res.voices)
        if (res?.default_voice_id) setVoiceId(res.default_voice_id)
      })
      .catch(() => {})
    const audioEl = audioRef.current
    return () => {
      active = false
      if (audioEl) {
        audioEl.pause()
      }
    }
  }, [])

  const handleToggleSpeak = async () => {
    if (speaking && audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
      setSpeaking(false)
      return
    }

    setLoadingAudio(true)
    try {
      const res = await meetingsService.speakSummary(meeting.id, { voiceId })
      if (!res.audio_url || !res.available) {
        addToast({
          title: 'Cartesia TTS unavailable',
          description: res.detail || 'Configure CARTESIA_API_KEY in backend.',
          tone: 'error',
        })
        return
      }
      const blobUrl = await voiceService.fetchAudioBlobUrl(res.audio_url)
      if (audioRef.current) {
        audioRef.current.src = blobUrl
        setSpeaking(true)
        await audioRef.current.play()
      }
    } catch (err) {
      setSpeaking(false)
      addToast({ title: 'Spoken summary failed', description: err.message, tone: 'error' })
    } finally {
      setLoadingAudio(false)
    }
  }

  return (
    <GlassCard className="p-5 space-y-4">
      <audio ref={audioRef} onEnded={() => setSpeaking(false)} className="hidden" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--color-purple)]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-[var(--text-primary)]">
              AI-Generated Executive Summary
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Synthesized across Groq Whisper Large V3 Turbo transcription, entity extraction, and grounded transcript context
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SelectField
            icon={Volume2}
            size="sm"
            name="summary_voice"
            value={voiceId}
            onChange={(e) => setVoiceId(e.target.value)}
            aria-label="Cartesia summary voice"
          >
            {voices.map((v) => (
              <option key={v.voice_id} value={v.voice_id}>
                {v.name}
              </option>
            ))}
          </SelectField>
          <button
            type="button"
            disabled={loadingAudio}
            onClick={handleToggleSpeak}
            className="tn-btn-secondary text-xs py-1.5"
          >
            {speaking ? (
              <>
                <Square className="h-3.5 w-3.5 text-[var(--color-error)]" />
                <span>Stop Audio</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5 text-[var(--color-purple)]" />
                <span>{loadingAudio ? 'Synthesizing...' : 'Listen to Summary'}</span>
              </>
            )}
          </button>
          <StatusBadge tone="neutral">
            <Zap className="h-3 w-3 text-[var(--color-purple)]" />
            High Impact
          </StatusBadge>
        </div>
      </div>

      {meeting.summaryPoints?.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {meeting.summaryPoints.map((pt) => (
            <div
              key={pt.code}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3.5 space-y-1.5"
            >
              <div
                className={`tn-font-mono text-[10px] font-semibold tracking-wider ${
                  pt.code.includes('SEC') ? 'text-[var(--color-green)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {pt.code}
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{pt.text}</p>
            </div>
          ))}
        </div>
      )}

      <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)] border-t border-[var(--border-subtle)] pt-3.5">
        {meeting.executiveSummary}
      </p>

      {meeting.metrics?.inferenceLatency && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">Key Focus</div>
            <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">Inference Latency</div>
            <div className="mt-0.5 text-[11px] text-[var(--color-green)]">{meeting.metrics.inferenceLatency}</div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">Security Stance</div>
            <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
              {meeting.metrics.securityStance}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--color-cyan)]">Opt-in only storage</div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">Infrastructure Cost</div>
            <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
              {meeting.metrics.infraCost}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--color-cyan)]">H100 Burst Pool</div>
          </div>
        </div>
      )}
    </GlassCard>
  )
}
