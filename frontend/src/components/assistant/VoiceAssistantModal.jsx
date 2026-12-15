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
  Volume2,
} from 'lucide-react'
import { SelectField } from '../common/SelectField'
import {
  downsampleFloat32ToInt16,
  encodePcm16ToWavBlob,
  voiceService,
} from '../../services/voiceService'

function formatMicrophoneError(err) {
  const name = err?.name || ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone permission denied. Allow mic access in your browser/OS settings or upload a WAV/MP3 clip.'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone detected. Check your connected mic and OS sound/privacy settings, or upload a WAV/MP3 clip.'
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Microphone is in use or blocked by another app/driver. Close other mic apps and try again.'
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return 'Your microphone does not support the requested audio settings. Try again or upload a WAV/MP3 clip.'
  }
  if (name === 'SecurityError') {
    return 'Microphone blocked by browser security policy (requires HTTPS or localhost).'
  }
  const detail = [name, err?.message].filter(Boolean).join(': ')
  return detail
    ? `Unable to access microphone (${detail}). Upload a WAV/MP3 question clip instead.`
    : 'Unable to access microphone. Upload a WAV/MP3 question clip instead.'
}

async function requestMicrophoneStream() {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    })
  } catch (err) {
    // Fallback to plain { audio: true } when specific constraints fail on a driver/browser
    if (
      err?.name === 'OverconstrainedError' ||
      err?.name === 'NotSupportedError' ||
      err?.name === 'TypeError'
    ) {
      return await navigator.mediaDevices.getUserMedia({ audio: true })
    }
    throw err
  }
}

export function VoiceAssistantModal({
  open,
  onClose,
  meetings = [],
  initialMeetingId = '',
  onVoiceTurn,
}) {
  const dialogRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const audioCtxRef = useRef(null)
  const processorRef = useRef(null)
  const sourceNodeRef = useRef(null)
  const gainNodeRef = useRef(null)
  const wsRef = useRef(null)
  const wsReadyRef = useRef(false)
  const wsErrorRef = useRef('')
  const pendingWsChunksRef = useRef([])
  const pcmChunksRef = useRef([])
  const liveTranscriptRef = useRef('')
  const finalHandledRef = useRef(false)
  const audioElRef = useRef(null)
  const activeAudioUrlRef = useRef(null)
  const fileInputRef = useRef(null)
  const submittingRef = useRef(false)

  const [selectedMeetingId, setSelectedMeetingId] = useState(initialMeetingId || '')
  const [voiceState, setVoiceState] = useState('Ready') // 'Ready' | 'Listening' | 'Processing' | 'Speaking'
  const [liveTranscript, setLiveTranscript] = useState('')
  const [lastExchange, setLastExchange] = useState(null)
  const [micError, setMicError] = useState('')

  const stopActiveAudio = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause()
      audioElRef.current.currentTime = 0
      audioElRef.current.removeAttribute('src')
    }
    if (activeAudioUrlRef.current) {
      URL.revokeObjectURL(activeAudioUrlRef.current)
      activeAudioUrlRef.current = null
    }
  }, [])

  const teardownCapture = useCallback(() => {
    if (processorRef.current) {
      try {
        processorRef.current.disconnect()
      } catch {
        // Ignore disconnect errors
      }
      processorRef.current.onaudioprocess = null
      processorRef.current = null
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect()
      } catch {
        // Ignore disconnect errors
      }
      sourceNodeRef.current = null
    }
    if (gainNodeRef.current) {
      try {
        gainNodeRef.current.disconnect()
      } catch {
        // Ignore disconnect errors
      }
      gainNodeRef.current = null
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close()
      } catch {
        // Ignore close errors
      }
      audioCtxRef.current = null
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop())
      mediaStreamRef.current = null
    }
  }, [])

  const closeWebSocket = useCallback(() => {
    wsReadyRef.current = false
    pendingWsChunksRef.current = []
    if (wsRef.current) {
      try {
        wsRef.current.onopen = null
        wsRef.current.onmessage = null
        wsRef.current.onerror = null
        wsRef.current.onclose = null
        if (
          wsRef.current.readyState === WebSocket.OPEN ||
          wsRef.current.readyState === WebSocket.CONNECTING
        ) {
          wsRef.current.close()
        }
      } catch {
        // Ignore close errors
      }
      wsRef.current = null
    }
  }, [])

  const cleanupMedia = useCallback(() => {
    teardownCapture()
    closeWebSocket()
    stopActiveAudio()
    pcmChunksRef.current = []
    liveTranscriptRef.current = ''
    wsErrorRef.current = ''
    finalHandledRef.current = false
    setLiveTranscript('')
    submittingRef.current = false
    setVoiceState('Ready')
  }, [teardownCapture, closeWebSocket, stopActiveAudio])

  useEffect(() => {
    if (!open) return
    const syncTimer = window.setTimeout(() => {
      setSelectedMeetingId(initialMeetingId || '')
      setMicError('')
      setLiveTranscript('')
      setLastExchange(null)
    }, 0)

    return () => {
      window.clearTimeout(syncTimer)
    }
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

  // Cleanup on unmount
  useEffect(() => () => cleanupMedia(), [cleanupMedia])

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
    setLastExchange(null)
    onClose?.()
  }

  const playBlobUrl = async (blobUrl) => {
    stopActiveAudio()
    if (!audioElRef.current || !dialogRef.current?.open) {
      URL.revokeObjectURL(blobUrl)
      setVoiceState('Ready')
      return
    }
    activeAudioUrlRef.current = blobUrl
    audioElRef.current.src = blobUrl
    setVoiceState('Speaking')
    try {
      await audioElRef.current.play()
    } catch {
      stopActiveAudio()
      setVoiceState('Ready')
      setMicError('Browser blocked automatic audio playback. Click Play Voice below to listen.')
    }
  }

  const playAnswerSpeech = async (answerText) => {
    if (!answerText) {
      setVoiceState('Ready')
      return
    }
    try {
      const audioBlobUrl = await voiceService.streamAudioBlobUrl(answerText)
      await playBlobUrl(audioBlobUrl)
    } catch (ttsErr) {
      setVoiceState('Ready')
      setMicError(ttsErr.message || 'Voice playback unavailable right now.')
    }
  }

  const handleReplayAnswer = async () => {
    if (voiceState === 'Speaking') {
      stopActiveAudio()
      setVoiceState('Ready')
      return
    }
    if (!lastExchange?.answer || submittingRef.current) return
    stopActiveAudio()
    setMicError('')
    await playAnswerSpeech(lastExchange.answer)
  }

  const submitRecognizedText = async (transcriptText) => {
    const cleanText = (transcriptText || '').trim()
    if (!cleanText) {
      setVoiceState('Ready')
      setMicError('No speech detected. Try speaking clearly closer to the microphone.')
      return
    }
    if (submittingRef.current) return

    submittingRef.current = true
    setVoiceState('Processing')
    setMicError('')
    try {
      const ragRes = await voiceService.askText(cleanText, {
        meetingId: activeMeetingId || null,
      })

      setLastExchange({
        question: cleanText,
        answer: ragRes.answer || '',
      })

      onVoiceTurn?.({
        meetingId: activeMeetingId || null,
        transcript: cleanText,
        answer: ragRes.answer,
        grounded: ragRes.grounded,
        citations: ragRes.citations || [],
      })

      await playAnswerSpeech(ragRes.answer)
    } catch (err) {
      setVoiceState('Ready')
      setMicError(err.message || 'Live voice query failed.')
    } finally {
      submittingRef.current = false
    }
  }

  const processAudioBlob = async (blob) => {
    if (submittingRef.current) return
    submittingRef.current = true
    setVoiceState('Processing')
    setMicError('')
    setLastExchange(null)
    try {
      const res = await voiceService.askWithAudio(blob, {
        meetingId: activeMeetingId || null,
        language: 'auto',
      })

      setLastExchange({
        question: res.transcript || '(Voice question)',
        answer: res.answer || '',
      })

      onVoiceTurn?.({
        meetingId: activeMeetingId || null,
        transcript: res.transcript || '(Voice question)',
        answer: res.answer,
        grounded: res.grounded,
        citations: res.citations || [],
      })

      if (res.audio_url && res.tts_available) {
        try {
          const audioBlobUrl = await voiceService.fetchAudioBlobUrl(res.audio_url)
          await playBlobUrl(audioBlobUrl)
        } catch {
          await playAnswerSpeech(res.answer)
        }
      } else if (res.answer) {
        await playAnswerSpeech(res.answer)
      } else {
        setVoiceState('Ready')
      }
    } catch (err) {
      setVoiceState('Ready')
      setMicError(err.message || 'Voice processing failed.')
    } finally {
      submittingRef.current = false
    }
  }

  const openDeepgramSocket = () => {
    closeWebSocket()
    wsErrorRef.current = ''
    finalHandledRef.current = false
    pendingWsChunksRef.current = []
    try {
      const wsUrl = voiceService.getLiveSttWebSocketUrl({ sampleRate: 16000 })
      const ws = new WebSocket(wsUrl)
      ws.binaryType = 'arraybuffer'
      wsRef.current = ws

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data)
          if (payload.type === 'ready') {
            wsReadyRef.current = true
            const queued = pendingWsChunksRef.current
            pendingWsChunksRef.current = []
            for (const buf of queued) {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(buf)
              }
            }
          } else if (payload.type === 'start_of_turn') {
            if (payload.text) {
              liveTranscriptRef.current = payload.text
              setLiveTranscript(payload.text)
            }
          } else if (payload.type === 'partial' && payload.text) {
            liveTranscriptRef.current = payload.text
            setLiveTranscript(payload.text)
          } else if (payload.type === 'final') {
            if (!finalHandledRef.current) {
              finalHandledRef.current = true
              const recognized = (payload.text || liveTranscriptRef.current || '').trim()
              teardownCapture()
              closeWebSocket()
              pcmChunksRef.current = []
              if (recognized) {
                setLiveTranscript(recognized)
                submitRecognizedText(recognized)
              } else {
                setVoiceState('Ready')
                setMicError('No speech detected by Deepgram. Please speak clearly and try again.')
              }
            }
          } else if (payload.type === 'error' && payload.detail) {
            wsErrorRef.current = payload.detail
            teardownCapture()
            closeWebSocket()
            pcmChunksRef.current = []
            setVoiceState('Ready')
            setMicError(payload.detail)
          }
        } catch {
          // Ignore malformed control frame
        }
      }
      ws.onerror = () => {
        wsReadyRef.current = false
        if (!wsErrorRef.current) {
          wsErrorRef.current = 'Unable to connect to Deepgram live speech WebSocket.'
        }
      }
      ws.onclose = () => {
        wsReadyRef.current = false
      }
      return ws
    } catch {
      wsErrorRef.current = 'Unable to open Deepgram live speech WebSocket.'
      return null
    }
  }

  const finalizeLiveRecording = async () => {
    teardownCapture()
    const bufferedPcm = pcmChunksRef.current
    pcmChunksRef.current = []

    if (wsErrorRef.current) {
      closeWebSocket()
      setVoiceState('Ready')
      setMicError(wsErrorRef.current)
      return
    }

    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN && !finalHandledRef.current) {
      setVoiceState('Processing')
      const result = await new Promise((resolve) => {
        let settled = false
        const timer = window.setTimeout(() => {
          if (!settled) {
            settled = true
            resolve({ status: 'timeout', text: liveTranscriptRef.current })
          }
        }, 3000)

        const prevOnMessage = ws.onmessage
        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data)
            if (payload.type === 'final' && !settled) {
              settled = true
              finalHandledRef.current = true
              window.clearTimeout(timer)
              resolve({ status: 'final', text: payload.text || liveTranscriptRef.current })
              return
            }
            if (payload.type === 'error' && !settled) {
              settled = true
              window.clearTimeout(timer)
              resolve({ status: 'error', detail: payload.detail || 'Deepgram live STT failed.' })
              return
            }
          } catch {
            // Ignore
          }
          prevOnMessage?.(event)
        }
        try {
          ws.send(JSON.stringify({ type: 'stop' }))
        } catch {
          if (!settled) {
            settled = true
            window.clearTimeout(timer)
            resolve({ status: 'timeout', text: liveTranscriptRef.current })
          }
        }
      })
      closeWebSocket()

      if (result.status === 'error') {
        setVoiceState('Ready')
        setMicError(result.detail)
        return
      }
      if (result.text && result.text.trim()) {
        setLiveTranscript(result.text.trim())
        await submitRecognizedText(result.text.trim())
        return
      }
    } else {
      closeWebSocket()
    }

    if (finalHandledRef.current) return

    // If audio was captured before the live socket completed, submit WAV directly to Deepgram /voice/ask
    if (bufferedPcm.length > 0) {
      const wavBlob = encodePcm16ToWavBlob(bufferedPcm, 16000)
      await processAudioBlob(wavBlob)
    } else {
      setVoiceState('Ready')
      setMicError('No audio captured. Please speak after starting the microphone.')
    }
  }

  const handleMicToggle = async () => {
    if (submittingRef.current || voiceState === 'Processing') return

    if (voiceState === 'Listening') {
      await finalizeLiveRecording()
      return
    }

    stopActiveAudio()
    setMicError('')
    setLiveTranscript('')
    setLastExchange(null)
    liveTranscriptRef.current = ''
    pcmChunksRef.current = []

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError(
        window.isSecureContext === false
          ? 'Microphone access requires HTTPS or localhost. Open via localhost/HTTPS or upload a WAV/MP3 clip.'
          : 'Microphone API unavailable in this browser. Upload a question audio file instead.'
      )
      return
    }

    try {
      const mediaStream = await requestMicrophoneStream()
      mediaStreamRef.current = mediaStream

      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) {
        throw new Error('Web Audio API (AudioContext) is not supported in this browser.')
      }
      // Use the hardware/browser native sample rate; downsampleFloat32ToInt16 converts to 16kHz linear16.
      const audioCtx = new AudioCtx()
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume()
      }
      audioCtxRef.current = audioCtx

      const source = audioCtx.createMediaStreamSource(mediaStream)
      sourceNodeRef.current = source

      const processor = audioCtx.createScriptProcessor(4096, 1, 1)
      processorRef.current = processor

      openDeepgramSocket()

      processor.onaudioprocess = (event) => {
        const inputData = event.inputBuffer.getChannelData(0)
        const int16Chunk = downsampleFloat32ToInt16(inputData, audioCtx.sampleRate, 16000)
        if (int16Chunk.length === 0) return

        pcmChunksRef.current.push(int16Chunk)
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          if (wsReadyRef.current) {
            wsRef.current.send(int16Chunk.buffer)
          } else if (pendingWsChunksRef.current.length < 40) {
            pendingWsChunksRef.current.push(int16Chunk.buffer)
          }
        }
      }

      const gainNode = audioCtx.createGain()
      gainNode.gain.value = 0
      gainNodeRef.current = gainNode
      source.connect(processor)
      processor.connect(gainNode)
      gainNode.connect(audioCtx.destination)
      setVoiceState('Listening')
    } catch (err) {
      teardownCapture()
      closeWebSocket()
      setMicError(formatMicrophoneError(err))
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
        setLastExchange(null)
        onClose?.()
      }}
      className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] shadow-2xl"
    >
      <div className="p-5 sm:p-6 flex flex-col justify-between gap-6">
        <audio
          ref={audioElRef}
          onEnded={() => {
            stopActiveAudio()
            setVoiceState('Ready')
          }}
          className="hidden"
        />

        {/* Top bar: Meeting selector + status badge */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <SelectField
              icon={FolderOpen}
              size="sm"
              wrapperClassName="max-w-[250px] min-w-0"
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
          </div>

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

        {/* Center glowing orb + real-time partial/final recognized speech preview */}
        <div className="flex flex-col items-center justify-center py-5 sm:py-7 gap-4">
          <div className="relative flex h-44 w-44 items-center justify-center">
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

          {(liveTranscript ||
            voiceState === 'Listening' ||
            (voiceState === 'Processing' && !lastExchange)) && (
            <div className="w-full max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-3.5 py-2.5 text-center text-xs text-[var(--text-secondary)]">
              {liveTranscript ||
                (voiceState === 'Processing'
                  ? 'Transcribing and generating response...'
                  : 'Listening... speak your question about the meeting.')}
            </div>
          )}

          {lastExchange && (
            <div className="w-full max-w-lg rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3.5 text-left space-y-2.5 shadow-sm">
              {lastExchange.question && (
                <div className="text-[11px] text-[var(--text-muted)] border-b border-[var(--border-subtle)] pb-2">
                  <span className="font-medium text-[var(--text-secondary)]">You: </span>
                  <span>{lastExchange.question}</span>
                </div>
              )}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--color-purple)]">
                    TalkNotes AI Answer
                  </span>
                  <button
                    type="button"
                    onClick={handleReplayAnswer}
                    disabled={voiceState === 'Listening' || voiceState === 'Processing'}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
                    title={voiceState === 'Speaking' ? 'Stop voice playback' : 'Play answer in voice mode'}
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[var(--color-purple)]" />
                    {voiceState === 'Speaking' ? 'Stop Audio' : 'Play Voice'}
                  </button>
                </div>
                <p className="max-h-40 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-primary)] pr-1">
                  {lastExchange.answer}
                </p>
              </div>
            </div>
          )}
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
            disabled={voiceState === 'Processing' || voiceState === 'Listening'}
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
              disabled={voiceState === 'Processing'}
              aria-label={voiceState === 'Listening' ? 'Stop recording' : 'Start recording'}
              className={`flex h-12 w-12 items-center justify-center rounded-full text-white shadow-md transition-transform active:scale-95 ${
                voiceState === 'Listening'
                  ? 'bg-[var(--color-error)]'
                  : 'bg-[var(--color-purple)] hover:opacity-95'
              } disabled:opacity-60`}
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
