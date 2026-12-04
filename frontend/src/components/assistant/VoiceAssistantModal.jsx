import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AudioLines,
  FolderOpen,
  Keyboard,
  Mic,
  MicOff,
  PhoneOff,
  Square,
  Upload,
} from 'lucide-react'
import { SelectField } from '../common/SelectField'
import { voiceService } from '../../services/voiceService'

export function VoiceAssistantModal({
  open,
  onClose,
  meetings = [],
  initialMeetingId = '',
  onVoiceTurn,
}) {
  const dialogRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const chunksRef = useRef([])
  const audioElRef = useRef(null)
  const fileInputRef = useRef(null)

  const [selectedMeetingId, setSelectedMeetingId] = useState(initialMeetingId || '')
  const [voiceState, setVoiceState] = useState('Ready') // 'Ready' | 'Listening' | 'Thinking' | 'Speaking'
  const [micError, setMicError] = useState('')

  const cleanupMedia = useCallback(() => {
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.onstop = null
        mediaRecorderRef.current.stop()
      }
    } catch {
      // Ignore recorder stop errors during teardown
    }
    mediaRecorderRef.current = null
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop())
      mediaStreamRef.current = null
    }
    if (audioElRef.current) {
      audioElRef.current.pause()
      audioElRef.current.currentTime = 0
    }
    setVoiceState('Ready')
  }, [])

  // Keep selected meeting synced when opening from AssistantPage
  useEffect(() => {
    if (!open) return
    const syncTimer = window.setTimeout(() => {
      setSelectedMeetingId(initialMeetingId || '')
      setMicError('')
    }, 0)
    return () => window.clearTimeout(syncTimer)
  }, [open, initialMeetingId])

  // Sync native <dialog> showModal() / close() with `open` prop
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open) {
      if (!dialog.open) {
        dialog.showModal()
      }
    } else if (dialog.open) {
      cleanupMedia()
      dialog.close()
    }
  }, [open, cleanupMedia])

  // Light-dismiss fallback for browsers lacking <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return

    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect()
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
    }

    let pressedOutside = false
    const onPointerDown = (e) => {
      pressedOutside = isOutside(e)
    }
    const onPointerUp = (e) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close()
      }
      pressedOutside = false
    }

    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('pointerup', onPointerUp)
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('pointerup', onPointerUp)
    }
  }, [])

  const activeMeetingId = selectedMeetingId

  const handleClose = () => {
    cleanupMedia()
    onClose?.()
  }

  const processAudioBlob = async (blob) => {
    setVoiceState('Thinking')
    setMicError('')
    try {
      const res = await voiceService.askWithAudio(blob, {
        meetingId: activeMeetingId || null,
        language: 'auto',
      })

      onVoiceTurn?.({
        meetingId: activeMeetingId || null,
        transcript: res.transcript || '(Voice question)',
        answer: res.answer,
        grounded: res.grounded,
        citations: res.citations || [],
      })

      if (res.audio_url && res.tts_available) {
        setVoiceState('Speaking')
        try {
          const audioBlobUrl = await voiceService.fetchAudioBlobUrl(res.audio_url)
          if (audioElRef.current && dialogRef.current?.open) {
            audioElRef.current.src = audioBlobUrl
            await audioElRef.current.play()
          } else {
            setVoiceState('Ready')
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
    }
  }

  const handleMicToggle = async () => {
    if (voiceState === 'Listening' && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop()
      return
    }

    setMicError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone API unavailable in this browser. Upload a question audio file instead.')
      return
    }

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = mediaStream
      const recorder = new MediaRecorder(mediaStream)
      chunksRef.current = []

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      recorder.onstop = () => {
        mediaStream.getTracks().forEach((t) => t.stop())
        mediaStreamRef.current = null
        const blob = new Blob(chunksRef.current, { type: 'audio/wav' })
        processAudioBlob(blob)
      }

      mediaRecorderRef.current = recorder
      recorder.start()
      setVoiceState('Listening')
    } catch {
      setMicError('Microphone permission denied. Upload a WAV/MP3 question clip instead.')
    }
  }

  const handleStop = () => {
    cleanupMedia()
  }

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-label="Voice Assistant"
      style={{ maxWidth: 'min(92vw, 680px)' }}
      onClose={() => {
        cleanupMedia()
        onClose?.()
      }}
      className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] shadow-2xl"
    >
      <div className="p-5 sm:p-6 flex flex-col justify-between gap-6">
        <audio ref={audioElRef} onEnded={() => setVoiceState('Ready')} className="hidden" />

        {/* Top bar: Meeting selector + status badge */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SelectField
            icon={FolderOpen}
            size="sm"
            wrapperClassName="max-w-[280px] min-w-0"
            name="voice_meeting_context"
            value={activeMeetingId}
            onChange={(e) => setSelectedMeetingId(e.target.value)}
            aria-label="Selected meeting context"
          >
            <option value="">All Workspace Meetings</option>
            {meetings.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </SelectField>

          <span className="inline-flex items-center rounded-full border border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] px-3 py-1 text-[11px] font-medium text-[var(--color-purple)]">
            {voiceState}
          </span>
        </div>

        {micError && (
          <div
            role="alert"
            className="rounded-xl border border-[rgba(245,184,107,0.3)] bg-[var(--color-warning-muted)] px-3.5 py-2 text-xs text-[var(--color-warning)]"
          >
            {micError}
          </div>
        )}

        {/* Center glowing orb */}
        <div className="flex flex-col items-center justify-center py-6 sm:py-8">
          <div className="relative flex h-48 w-48 items-center justify-center">
            <div
              className={`absolute inset-0 rounded-full border border-[var(--color-purple-border)] bg-[radial-gradient(circle,rgba(145,119,255,0.22)_0%,transparent_70%)] ${
                voiceState !== 'Ready' ? 'tn-voice-ring' : ''
              }`}
            />
            <div className="relative flex h-32 w-32 flex-col items-center justify-center rounded-full border-2 border-[var(--color-cyan)] bg-[var(--bg-card-secondary)] shadow-sm">
              <AudioLines className="h-8 w-8 text-[var(--text-primary)]" />
              <span className="mt-1 tn-font-mono text-[11px] text-[var(--color-cyan)]">
                {voiceState}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom action bar matching voice orb controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp3,.wav,.m4a,audio/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) processAudioBlob(file)
              e.target.value = ''
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={voiceState === 'Thinking'}
            className="tn-btn-secondary text-xs"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Audio Question</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              className="tn-btn-secondary text-xs"
            >
              <Keyboard className="h-3.5 w-3.5" />
              <span>Switch to Text</span>
            </button>

            <button
              type="button"
              autoFocus
              onClick={handleMicToggle}
              disabled={voiceState === 'Thinking'}
              aria-label={voiceState === 'Listening' ? 'Stop recording' : 'Start recording'}
              className={`flex h-12 w-12 items-center justify-center rounded-full text-white shadow-md transition-transform active:scale-95 ${
                voiceState === 'Listening'
                  ? 'bg-[var(--color-error)]'
                  : 'bg-[var(--color-purple)] hover:opacity-95'
              }`}
            >
              {voiceState === 'Listening' ? (
                <MicOff className="h-5 w-5" />
              ) : (
                <Mic className="h-5 w-5" />
              )}
            </button>

            <button
              type="button"
              onClick={handleStop}
              className="tn-btn-secondary text-xs"
            >
              <Square className="h-3.5 w-3.5 text-[var(--color-error)]" />
              <span>Stop</span>
            </button>

            <button
              type="button"
              onClick={handleClose}
              className="tn-btn-secondary text-xs text-[var(--color-error)]"
            >
              <PhoneOff className="h-3.5 w-3.5" />
              <span>End</span>
            </button>
          </div>
        </div>
      </div>
    </dialog>
  )
}
