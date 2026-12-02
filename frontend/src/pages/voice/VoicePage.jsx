import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AudioLines,
  Download,
  ExternalLink,
  Headphones,
  Keyboard,
  Mic,
  MicOff,
  PhoneOff,
  Sparkles,
  Square,
} from 'lucide-react'
import { CopyButton } from '../../components/common/CopyButton'
import { GlassCard } from '../../components/common/GlassCard'
import { SpeakerAvatar } from '../../components/common/SpeakerAvatar'
import { StatusBadge } from '../../components/common/StatusBadge'
import { useAuth, useMeetings, useToast } from '../../hooks/useAppState'
import { assistantService } from '../../services/assistantService'

const VOICE_EQ = [32, 65, 48, 82, 54, 92, 68, 76, 44, 88, 72, 95, 64, 52, 84, 60, 46, 78, 56, 38]

const INITIAL_VOICE_STREAM = [
  {
    id: 'vs-1',
    role: 'user',
    speaker: 'Alex Morgan',
    time: '10:41 AM',
    text: '"What was the launch date agreed upon for the synthetic voice clone beta?"',
  },
  {
    id: 'vs-2',
    role: 'ai',
    speaker: 'TalkNotes Voice',
    latency: 'Answered in 1.1s',
    text: '"Marcus confirmed September 18th for internal dogfooding, followed by Tier-1 enterprise customers on October 4th."',
    citation: '[14:02 Marcus K. • Sprint Alignment]',
  },
  {
    id: 'vs-3',
    role: 'user',
    speaker: 'Alex Morgan (Voice Input)',
    liveLabel: 'Live STT',
    text: '"Can you summarize the top compliance concerns raised by Sarah during the architecture review?"',
  },
  {
    id: 'vs-4',
    role: 'ai',
    speaker: 'TalkNotes Voice (Synthesizing)',
    streaming: true,
    text: '"Sarah highlighted two mandatory requirements: first, zero long-term retention on unencrypted audio stems, and second, automated SOC2 Type II cryptographic log sanitization prior to enterprise client onboarding."',
  },
]

export function VoicePage() {
  const { user } = useAuth()
  const { meetings } = useMeetings()
  const { addToast } = useToast()
  const navigate = useNavigate()

  const [selectedMeetingId, setSelectedMeetingId] = useState(meetings[0]?.id || 'rec_8f99d10')
  const [voiceState, setVoiceState] = useState('Ready') // 'Ready' | 'Listening' | 'Thinking' | 'Speaking'
  const [stream, setStream] = useState(INITIAL_VOICE_STREAM)
  const [audioOutput, setAudioOutput] = useState('AirPods Pro (Spatial)')
  const [speed, setSpeed] = useState('1.0x')
  const [sessionSeconds, setSessionSeconds] = useState(0)
  const [lastLatency, setLastLatency] = useState('--')
  const [micPermissionMsg, setMicPermissionMsg] = useState('')
  const [latestCitation, setLatestCitation] = useState(null)

  const mediaRecorderRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const audioChunksRef = useRef([])
  const audioPlayerRef = useRef(null)

  const userId = user?.id || 'usr_alex_01'
  const userName = user?.name || 'Alex Morgan'
  const selectedMeeting = meetings.find((m) => m.id === selectedMeetingId) || null

  useEffect(() => {
    const id = setInterval(() => setSessionSeconds((s) => s + 1), 1000)
    return () => clearInterval(id)
  }, [])

  const stopMediaTracks = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop())
      mediaStreamRef.current = null
    }
  }

  const stopAudioPlayback = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause()
      audioPlayerRef.current.currentTime = 0
      audioPlayerRef.current = null
    }
    setVoiceState((prev) => (prev === 'Speaking' ? 'Ready' : prev))
  }

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop()
      }
      stopMediaTracks()
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause()
        audioPlayerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.playbackRate = parseFloat(speed) || 1.0
    }
  }, [speed])

  const formatDuration = (sec) => {
    const m = Math.floor(sec / 60)
    const s = sec % 60
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }

  const playResponseAudio = async (audioUrl) => {
    if (!audioUrl) {
      setVoiceState('Ready')
      return
    }
    stopAudioPlayback()
    const audio = new Audio(audioUrl)
    audio.playbackRate = parseFloat(speed) || 1.0
    audioPlayerRef.current = audio
    audio.onended = () => {
      audioPlayerRef.current = null
      setVoiceState('Ready')
    }
    audio.onerror = () => {
      audioPlayerRef.current = null
      setVoiceState('Ready')
    }
    try {
      setVoiceState('Speaking')
      await audio.play()
    } catch {
      setVoiceState('Ready')
      addToast({
        title: 'Audio playback blocked',
        description: 'Click play or allow browser audio playback to hear the spoken answer.',
        tone: 'info',
      })
    }
  }

  const sendAudioBlobToBackend = async (audioBlob, filename) => {
    setVoiceState('Thinking')
    const startedAt = performance.now()

    try {
      const res = await assistantService.voiceQuery({
        userId,
        userName,
        audioBlob,
        filename,
        meetingId: selectedMeetingId === 'all' ? null : selectedMeetingId,
        meeting: selectedMeeting,
        meetings,
      })

      const elapsedSec = ((performance.now() - startedAt) / 1000).toFixed(2)
      setLastLatency(`${elapsedSec}s`)

      const primaryCitation = res.citations?.[0] || null
      if (primaryCitation) {
        setLatestCitation({
          meetingId: selectedMeetingId === 'all' ? meetings[0]?.id : selectedMeetingId,
          ...primaryCitation,
        })
      }

      setStream((prev) => [
        ...prev,
        {
          id: `vs-u-${Date.now()}`,
          role: 'user',
          speaker: `${userName} (Voice Input)`,
          liveLabel: 'Gemini STT',
          text: `"${res.transcribedQuestion}"`,
        },
        {
          id: `vs-ai-${Date.now()}`,
          role: 'ai',
          speaker: 'TalkNotes Voice',
          latency: `Answered in ${elapsedSec}s`,
          text: `"${res.answer}"`,
          citation: primaryCitation
            ? `[${primaryCitation.timestamp} ${primaryCitation.speaker} • ${primaryCitation.meetingTitle}]`
            : null,
        },
      ])

      await playResponseAudio(res.audioUrl)
    } catch (err) {
      setVoiceState('Ready')
      addToast({
        title: 'Voice query failed',
        description: err?.message || 'Could not reach backend /chat/voice.',
        tone: 'error',
      })
    }
  }

  const handleSuggestedPrompt = async (spokenText) => {
    if (voiceState === 'Thinking' || voiceState === 'Listening') return
    stopAudioPlayback()
    setVoiceState('Thinking')
    const startedAt = performance.now()

    setStream((prev) => [
      ...prev,
      {
        id: `vs-${Date.now()}`,
        role: 'user',
        speaker: `${userName} (Quick Prompt)`,
        liveLabel: 'Text Query',
        text: `"${spokenText}"`,
      },
    ])

    try {
      const reply = await assistantService.query({
        userId,
        userName,
        question: spokenText,
        scope: selectedMeetingId === 'all' ? 'all' : 'this',
        meeting: selectedMeeting,
        meetings,
      })

      const elapsedSec = ((performance.now() - startedAt) / 1000).toFixed(2)
      setLastLatency(`${elapsedSec}s`)

      if (reply.citation) {
        setLatestCitation({
          meetingId: selectedMeetingId === 'all' ? meetings[0]?.id : selectedMeetingId,
          ...reply.citation,
        })
      }

      setStream((prev) => [
        ...prev,
        {
          id: `vs-ai-${Date.now()}`,
          role: 'ai',
          speaker: 'TalkNotes Voice',
          latency: `Answered in ${elapsedSec}s`,
          text: `"${reply.text}"`,
          citation: reply.citation
            ? `[${reply.citation.timestamp} ${reply.citation.speaker} • ${reply.citation.meetingTitle}]`
            : null,
        },
      ])
    } catch (err) {
      addToast({
        title: 'Query failed',
        description: err?.message || 'Could not reach backend /chat/text.',
        tone: 'error',
      })
    } finally {
      setVoiceState('Ready')
    }
  }

  const handleMicToggle = async () => {
    if (voiceState === 'Thinking') return

    if (voiceState === 'Listening') {
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop()
      } else {
        stopMediaTracks()
        setVoiceState('Ready')
      }
      return
    }

    stopAudioPlayback()
    setMicPermissionMsg('')

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicPermissionMsg('Microphone recording is not supported in this browser.')
      return
    }

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = mediaStream
      audioChunksRef.current = []

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || ''
      const recorder = mimeType
        ? new MediaRecorder(mediaStream, { mimeType })
        : new MediaRecorder(mediaStream)

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      recorder.onstop = () => {
        stopMediaTracks()
        const recordedType = recorder.mimeType || 'audio/webm'
        const ext = recordedType.includes('ogg') ? 'ogg' : 'webm'
        const blob = new Blob(audioChunksRef.current, { type: recordedType })
        audioChunksRef.current = []

        if (blob.size === 0) {
          setVoiceState('Ready')
          addToast({ title: 'No audio captured', description: 'Please speak into the microphone and try again.', tone: 'info' })
          return
        }

        sendAudioBlobToBackend(blob, `voice_query.${ext}`)
      }

      mediaRecorderRef.current = recorder
      recorder.start()
      setVoiceState('Listening')
    } catch {
      stopMediaTracks()
      setVoiceState('Ready')
      setMicPermissionMsg('Microphone permission denied or unavailable. Please allow mic access in your browser.')
    }
  }

  const cycleSpeed = () => {
    const order = ['1.0x', '1.25x', '1.5x']
    setSpeed(order[(order.indexOf(speed) + 1) % order.length])
  }

  const stateDescription =
    voiceState === 'Listening'
      ? 'Listening to Microphone — click mic again to send'
      : voiceState === 'Thinking'
      ? 'Transcribing & Retrieving grounded answer via Gemini...'
      : voiceState === 'Speaking'
      ? 'Speaking Answer via Edge-TTS Neural Voice'
      : 'Ready for Hands-Free Voice Query'

  return (
    <div className="space-y-4">
      {/* Top Voice Telemetry Bar */}
      <GlassCard secondary className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge tone="green" dot>
            <span className="tn-font-mono">VOICE INTELLIGENCE SESSION</span>
          </StatusBadge>
          <span className="text-[var(--text-muted)]">
            Live Latency: <strong className="text-[var(--color-green)]">{lastLatency}</strong>
          </span>
          <span className="hidden md:inline text-[var(--text-muted)]">
            Model: <strong className="text-[var(--text-primary)]">Gemini 2.5 Flash + Edge-TTS</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone="cyan">VAD: Active</StatusBadge>
          <StatusBadge tone="purple">Conf: 99.8%</StatusBadge>
          <StatusBadge tone="green">Dual-Mic Beamforming</StatusBadge>
        </div>
      </GlassCard>

      {micPermissionMsg && (
        <div className="rounded-xl border border-[rgba(245,184,107,0.3)] bg-[var(--color-warning-muted)] px-4 py-2 text-xs text-[var(--color-warning)]">
          {micPermissionMsg}
        </div>
      )}

      {/* Main 2-Column Voice Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left/Center Main Voice Orb */}
        <GlassCard className="xl:col-span-7 p-5 flex flex-col justify-between gap-6 bg-[radial-gradient(circle_at_50%_45%,rgba(145,119,255,0.16),transparent_62%),var(--bg-card)]">
          {/* Context Header + State Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-3 py-1.5 text-xs">
              <span className="text-[var(--text-muted)]">Auditing:</span>
              <select
                value={selectedMeetingId}
                onChange={(e) => setSelectedMeetingId(e.target.value)}
                aria-label="Selected meeting context"
                className="bg-transparent font-semibold text-[var(--text-primary)] focus:outline-none"
              >
                <option value="all">All Meetings ({meetings.length})</option>
                {meetings.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
              <span className="rounded bg-[var(--color-purple-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-purple)]">
                24 Mtgs
              </span>
            </div>

            <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-1 text-[11px]">
              {['Ready', 'Listening', 'Thinking', 'Speaking'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setVoiceState(st)}
                  className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                    voiceState === st
                      ? 'bg-[var(--color-purple)] text-white shadow'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {voiceState === st ? `• ${st}` : st}
                </button>
              ))}
            </div>
          </div>

          {/* Centerpiece Circular Orb */}
          <div className="flex flex-col items-center justify-center py-6 space-y-6">
            <div className="relative flex h-56 w-56 items-center justify-center">
              <div
                className={`absolute inset-0 rounded-full border border-[var(--color-purple-border)] bg-[radial-gradient(circle,rgba(145,119,255,0.22)_0%,transparent_70%)] ${
                  voiceState !== 'Ready' ? 'tn-voice-ring' : ''
                }`}
              />
              <div className="absolute inset-5 rounded-full border border-[rgba(119,200,255,0.35)]" />
              <div className="relative flex h-36 w-36 flex-col items-center justify-center rounded-full border-2 border-[var(--color-cyan)] bg-[var(--bg-card-secondary)] shadow-[0_0_40px_rgba(119,200,255,0.25)]">
                <AudioLines className="h-8 w-8 text-[var(--text-primary)]" />
                <span className="mt-1.5 tn-font-mono text-[11px] font-medium text-[var(--color-cyan)]">
                  48 kHz HD
                </span>
              </div>
            </div>

            {/* Equalizer Bars */}
            <div className="flex h-10 items-end justify-center gap-1.5 w-full max-w-sm">
              {VOICE_EQ.map((h, i) => (
                <span
                  key={i}
                  style={{ height: `${h}%`, animationDelay: `${i * 0.05}s` }}
                  className={`w-1.5 rounded-full ${
                    i % 3 === 0
                      ? 'bg-[var(--color-green)]'
                      : i % 2 === 0
                      ? 'bg-[var(--color-purple)]'
                      : 'bg-[var(--color-cyan)]'
                  } ${voiceState !== 'Ready' ? 'tn-eq-bar' : ''}`}
                />
              ))}
            </div>

            <div className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-4 py-1.5 text-xs text-[var(--text-primary)] inline-flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  voiceState === 'Listening'
                    ? 'bg-[var(--color-purple)]'
                    : voiceState === 'Thinking'
                    ? 'bg-[var(--color-warning)]'
                    : 'bg-[var(--color-green)]'
                }`}
              />
              <span>{stateDescription}</span>
            </div>
          </div>

          {/* Bottom Acoustic Telemetry */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
            <div className="flex flex-wrap items-center gap-4">
              <span>
                Noise Isolation: <strong className="text-[var(--color-green)]">-42dB</strong>
              </span>
              <span>
                Bitrate: <strong className="text-[var(--color-cyan)]">256kbps Opus</strong>
              </span>
            </div>
            <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-2.5 py-1 text-[var(--text-secondary)]">
              Tap spacebar to barge in
            </span>
          </div>
        </GlassCard>

        {/* Right Panel: Real-Time Conversational Stream */}
        <GlassCard className="xl:col-span-5 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-sm font-semibold text-[var(--text-primary)]">
                Real-Time Conversational Stream
              </h1>
              <div className="flex items-center gap-1.5">
                <CopyButton
                  text={stream.map((s) => `${s.speaker}: ${s.text}`).join('\n')}
                  iconOnly
                  label="Copy voice transcript"
                />
                <button
                  type="button"
                  onClick={() =>
                    addToast({ title: 'Session transcript exported', tone: 'success' })
                  }
                  aria-label="Download session stream"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {stream.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-xl border p-3.5 space-y-1.5 ${
                    msg.role === 'ai'
                      ? 'border-[var(--color-purple-border)] bg-[var(--bg-card-secondary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-input)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                      {msg.role === 'ai' && (
                        <Sparkles className="h-3.5 w-3.5 text-[var(--color-purple)]" />
                      )}
                      {msg.speaker}
                    </span>
                    <span className="text-[var(--color-green)]">
                      {msg.latency || msg.liveLabel || (msg.streaming ? '• Streaming' : msg.time)}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{msg.text}</p>
                  {msg.citation && (
                    <span className="inline-block rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5 tn-font-mono text-[10px] text-[var(--color-cyan)]">
                      {msg.citation}
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-1">
              <div className="text-[11px] text-[var(--text-muted)]">
                Suggested Hands-Free Follow-ups:
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  'Who owns the sanitization timeline?',
                  'Draft a Slack summary for Sarah',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSuggestedPrompt(q)}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--color-purple-border)] hover:text-[var(--text-primary)]"
                  >
                    &ldquo;{q}&rdquo;
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <SpeakerAvatar initials="SL" name="Sarah Lin" color="#45D6AD" size="sm" />
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  Sarah Lin{' '}
                  <span className="text-[10px] font-normal text-[var(--text-muted)]">
                    Author of cited note
                  </span>
                </div>
                <div className="truncate text-[10px] text-[var(--text-muted)]">
                  Security &amp; Enterprise Architecture Lead
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                navigate(
                  `/meetings/${
                    latestCitation?.meetingId ||
                    (selectedMeetingId === 'all' ? meetings[0]?.id : selectedMeetingId)
                  }?t=${latestCitation?.seconds || 1690}`
                )
              }
              className="tn-btn-secondary text-[11px] py-1 px-2.5 shrink-0"
            >
              <ExternalLink className="h-3 w-3" />
              <span>Jump to Segment</span>
            </button>
          </div>
        </GlassCard>
      </div>

      {/* Bottom Voice Control Dock */}
      <GlassCard className="p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-3 py-1.5 text-xs">
            <Headphones className="h-3.5 w-3.5 text-[var(--color-purple)]" />
            <select
              value={audioOutput}
              onChange={(e) => setAudioOutput(e.target.value)}
              aria-label="Audio output device"
              className="bg-transparent text-xs text-[var(--text-primary)] focus:outline-none"
            >
              <option>AirPods Pro (Spatial)</option>
              <option>MacBook Pro Speakers</option>
              <option>Studio Monitor USB</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => navigate('/assistant')}
            className="tn-btn-secondary text-xs py-1.5"
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span>Switch to Text</span>
          </button>

          <button type="button" onClick={cycleSpeed} className="tn-btn-secondary text-xs py-1.5">
            {speed} Speed
          </button>

          <span className="tn-font-mono text-xs text-[var(--text-muted)] px-2">
            {formatDuration(sessionSeconds)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] px-3 py-2 text-xs font-medium text-[var(--color-error)] hover:brightness-110"
          >
            <PhoneOff className="h-3.5 w-3.5" />
            <span>End Session</span>
          </button>

          <button
            type="button"
            onClick={handleMicToggle}
            aria-label={voiceState === 'Listening' ? 'Stop listening' : 'Start voice input'}
            className={`flex h-12 w-12 items-center justify-center rounded-full text-white transition-transform hover:scale-105 ${
              voiceState === 'Listening'
                ? 'bg-[var(--color-error)] shadow-[0_0_24px_rgba(255,119,119,0.55)]'
                : 'bg-[var(--color-purple)] shadow-[0_0_24px_rgba(145,119,255,0.55)]'
            }`}
          >
            {voiceState === 'Listening' ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={stopAudioPlayback}
            className="tn-btn-secondary text-xs py-2"
          >
            <Square className="h-3.5 w-3.5 text-[var(--color-error)] fill-current" />
            <span>Stop Speaking</span>
          </button>

          <span className="hidden md:inline text-[11px] text-[var(--text-muted)]">
            Hold <kbd className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5">Space</kbd> to talk
          </span>
        </div>
      </GlassCard>
    </div>
  )
}
