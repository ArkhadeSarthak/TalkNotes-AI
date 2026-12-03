import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AudioLines,
  Keyboard,
  Mic,
  MicOff,
  PhoneOff,
  Sparkles,
  Square,
  Upload,
} from 'lucide-react'
import { GlassCard } from '../../components/common/GlassCard'
import { StatusBadge } from '../../components/common/StatusBadge'
import { useMeetings, useToast } from '../../hooks/useAppState'
import { formatSeconds } from '../../services/meetingsService'
import { voiceService } from '../../services/voiceService'

const FALLBACK_VOICES = [
  { voice_id: '3945925b-9143-4b7d-9ab5-cc4878001106', name: 'Max (Sonic 3.6)' },
  { voice_id: '87bc56aa-ab01-4baa-9071-77d497064686', name: 'Jordan' },
  { voice_id: '16a4052e-1f11-47ac-95f5-9330bee062f9', name: 'Courtney' },
  { voice_id: '81cd8d19-45e7-47b2-ad0e-bcd94f557ad0', name: 'Pippa' },
]

export function VoicePage() {
  const { meetings } = useMeetings()
  const { addToast } = useToast()
  const navigate = useNavigate()

  const [selectedMeetingId, setSelectedMeetingId] = useState('')
  const [voiceState, setVoiceState] = useState('Ready') // 'Ready' | 'Listening' | 'Thinking' | 'Speaking'
  const [language, setLanguage] = useState('auto')
  const [voiceId, setVoiceId] = useState('3945925b-9143-4b7d-9ab5-cc4878001106')
  const [voices, setVoices] = useState(FALLBACK_VOICES)
  const [stream, setStream] = useState([])
  const [micError, setMicError] = useState('')

  useEffect(() => {
    let active = true
    voiceService
      .listVoices()
      .then((res) => {
        if (!active) return
        if (res?.voices?.length) setVoices(res.voices)
        if (res?.default_voice_id) setVoiceId(res.default_voice_id)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const mediaRecorderRef = useRef(null)
  const chunksRef = useRef([])
  const audioElRef = useRef(null)
  const fileInputRef = useRef(null)

  const activeMeetingId = selectedMeetingId || meetings[0]?.id || ''

  const processAudioBlob = async (blob) => {
    setVoiceState('Thinking')
    setMicError('')
    try {
      const res = await voiceService.askWithAudio(blob, {
        meetingId: activeMeetingId || null,
        language,
        voiceId,
      })

      setStream((prev) => [
        ...prev,
        {
          id: `u-${Date.now()}`,
          role: 'user',
          speaker: 'Your Voice Input',
          text: res.transcript || '(No speech detected)',
        },
        {
          id: `a-${Date.now()}`,
          role: 'ai',
          speaker: 'TalkNotes Voice',
          grounded: res.grounded,
          text: res.answer,
          citations: res.citations || [],
        },
      ])

      if (res.audio_url && res.tts_available) {
        setVoiceState('Speaking')
        try {
          const audioBlobUrl = await voiceService.fetchAudioBlobUrl(res.audio_url)
          if (audioElRef.current) {
            audioElRef.current.src = audioBlobUrl
            await audioElRef.current.play()
          }
        } catch {
          setVoiceState('Ready')
        }
      } else {
        setVoiceState('Ready')
      }
    } catch (err) {
      setVoiceState('Ready')
      setMicError(err.message || 'Voice processing failed.')
      addToast({ title: 'Voice pipeline error', description: err.message, tone: 'error' })
    }
  }

  const handleMicToggle = async () => {
    if (voiceState === 'Listening' && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop()
      return
    }

    setMicError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone API unavailable in this browser. You can upload an audio clip instead.')
      return
    }

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(mediaStream)
      chunksRef.current = []

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      recorder.onstop = () => {
        mediaStream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunksRef.current, { type: 'audio/wav' })
        processAudioBlob(blob)
      }

      mediaRecorderRef.current = recorder
      recorder.start()
      setVoiceState('Listening')
    } catch {
      setMicError('Microphone permission denied. Upload a WAV/MP3 question clip to test Voice AI.')
    }
  }

  return (
    <div className="space-y-4">
      <audio ref={audioElRef} onEnded={() => setVoiceState('Ready')} className="hidden" />

      <GlassCard secondary className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <StatusBadge tone="green" dot>
          <span className="tn-font-mono">VOICE INTELLIGENCE SESSION (GROQ WHISPER STT + RAG + CARTESIA TTS)</span>
        </StatusBadge>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={voiceId}
            onChange={(e) => setVoiceId(e.target.value)}
            aria-label="Cartesia TTS voice"
            className="tn-input py-1 text-xs w-auto"
          >
            {voices.map((v) => (
              <option key={v.voice_id} value={v.voice_id}>
                Voice: {v.name}
              </option>
            ))}
          </select>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label="Voice language"
            className="tn-input py-1 text-xs w-auto"
          >
            <option value="auto">Auto (EN / HI / MR)</option>
            <option value="en">English</option>
            <option value="hi">Hindi</option>
            <option value="mr">Marathi</option>
          </select>
        </div>
      </GlassCard>

      {micError && (
        <div className="rounded-xl border border-[rgba(245,184,107,0.3)] bg-[var(--color-warning-muted)] px-4 py-2 text-xs text-[var(--color-warning)]">
          {micError}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <GlassCard className="xl:col-span-7 p-5 flex flex-col justify-between gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={activeMeetingId}
              onChange={(e) => setSelectedMeetingId(e.target.value)}
              aria-label="Selected meeting context"
              className="tn-input w-auto text-xs"
            >
              <option value="">All Workspace Meetings</option>
              {meetings.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
            <StatusBadge tone="purple">{voiceState}</StatusBadge>
          </div>

          <div className="flex flex-col items-center justify-center py-8 space-y-5">
            <div className="relative flex h-48 w-48 items-center justify-center">
              <div
                className={`absolute inset-0 rounded-full border border-[var(--color-purple-border)] bg-[radial-gradient(circle,rgba(145,119,255,0.22)_0%,transparent_70%)] ${
                  voiceState !== 'Ready' ? 'tn-voice-ring' : ''
                }`}
              />
              <div className="relative flex h-32 w-32 flex-col items-center justify-center rounded-full border-2 border-[var(--color-cyan)] bg-[var(--bg-card-secondary)]">
                <AudioLines className="h-8 w-8 text-[var(--text-primary)]" />
                <span className="mt-1 tn-font-mono text-[11px] text-[var(--color-cyan)]">
                  {voiceState}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".mp3,.wav,.m4a,audio/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) processAudioBlob(file)
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="tn-btn-secondary text-xs"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload Audio Question</span>
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/assistant')}
                className="tn-btn-secondary text-xs"
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span>Switch to Text</span>
              </button>
              <button
                type="button"
                onClick={handleMicToggle}
                aria-label={voiceState === 'Listening' ? 'Stop recording' : 'Start recording'}
                className={`flex h-12 w-12 items-center justify-center rounded-full text-white ${
                  voiceState === 'Listening' ? 'bg-[var(--color-error)]' : 'bg-[var(--color-purple)]'
                }`}
              >
                {voiceState === 'Listening' ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  audioElRef.current?.pause()
                  setVoiceState('Ready')
                }}
                className="tn-btn-secondary text-xs"
              >
                <Square className="h-3.5 w-3.5 text-[var(--color-error)]" />
                <span>Stop</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="tn-btn-secondary text-xs text-[var(--color-error)]"
              >
                <PhoneOff className="h-3.5 w-3.5" />
                <span>End</span>
              </button>
            </div>
          </div>
        </GlassCard>

        <GlassCard className="xl:col-span-5 p-5 space-y-3">
          <h1 className="text-sm font-semibold text-[var(--text-primary)]">
            Real-Time Voice Conversation
          </h1>

          {stream.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">
              Click the microphone button or upload a voice question clip to transcribe with
              Groq Whisper Large V3 Turbo, retrieve grounded answers, and synthesize spoken replies with Cartesia Sonic TTS.
            </p>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto">
              {stream.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-xl border p-3.5 space-y-1.5 ${
                    msg.role === 'ai'
                      ? 'border-[var(--color-purple-border)] bg-[var(--bg-card-secondary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-input)]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-primary)]">
                    <span className="inline-flex items-center gap-1.5">
                      {msg.role === 'ai' && <Sparkles className="h-3.5 w-3.5 text-[var(--color-purple)]" />}
                      {msg.speaker}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{msg.text}</p>
                  {msg.citations?.map((c, i) => (
                    <div key={i} className="tn-font-mono text-[10px] text-[var(--color-cyan)]">
                      [{formatSeconds(c.start_time)}] {c.speaker_label}: &ldquo;{c.text}&rdquo;
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  )
}
