import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  FileSearch,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react'
import { AudioWaveform } from '../../components/audio/AudioWaveform'
import { VoiceAssistantModal } from '../../components/assistant/VoiceAssistantModal'
import { CopyButton } from '../../components/common/CopyButton'
import { GlassCard } from '../../components/common/GlassCard'
import { SpeakerAvatar } from '../../components/common/SpeakerAvatar'
import { StatusBadge } from '../../components/common/StatusBadge'
import { useAuth, useMeetings, useToast } from '../../hooks/useAppState'
import { assistantService } from '../../services/assistantService'
import { formatSeconds, meetingsService } from '../../services/meetingsService'
import { voiceService } from '../../services/voiceService'

export function AssistantPage() {
  const { user } = useAuth()
  const { meetings } = useMeetings()
  const { addToast } = useToast()
  const [searchParams] = useSearchParams()
  const [voiceModalOpen, setVoiceModalOpen] = useState(false)

  const meetingParam = searchParams.get('meeting')
  const completedMeetings = meetings.filter((m) => m.status === 'completed')
  const [selectedMeetingId, setSelectedMeetingId] = useState(meetingParam || '')
  const scopedMeeting =
    meetings.find((m) => m.id === selectedMeetingId) ||
    meetings.find((m) => m.id === meetingParam) ||
    completedMeetings[0] ||
    meetings[0] ||
    null

  const [sessions, setSessions] = useState([])
  const [activeSessionId, setActiveSessionId] = useState(null)
  const [messagesBySession, setMessagesBySession] = useState({})
  const [draftMessages, setDraftMessages] = useState([])
  const [scope, setScope] = useState(meetingParam ? 'meeting' : 'all')
  const [input, setInput] = useState('')
  const [sendingSessionId, setSendingSessionId] = useState(null)
  const [loadingSessions, setLoadingSessions] = useState(true)
  const [inspectorPlaying, setInspectorPlaying] = useState(false)
  const [inspectorLoadingAudio, setInspectorLoadingAudio] = useState(false)
  const [inspectorProgress, setInspectorProgress] = useState(0)
  const [selectedCitationBySession, setSelectedCitationBySession] = useState({})
  const [speakingMsgId, setSpeakingMsgId] = useState(null)
  const audioRef = useRef(null)
  const inspectorAudioRef = useRef(null)
  const inspectorAudioCacheRef = useRef({})
  const inspectorSegmentBoundsRef = useRef({ start: 0, end: 0 })
  const pendingInspectorSeekRef = useRef(null)
  const lastCompositionEndAtRef = useRef(null)
  const activeSessionIdRef = useRef(null)
  const messagesEndRef = useRef(null)

  const messages = activeSessionId ? (messagesBySession[activeSessionId] ?? []) : draftMessages
  const loadingSessionMessages = Boolean(
    activeSessionId && messagesBySession[activeSessionId] === undefined
  )
  const sending = Boolean(
    sendingSessionId &&
      ((activeSessionId && sendingSessionId === activeSessionId) ||
        (!activeSessionId && sendingSessionId === '__creating__'))
  )
  const selectedCitation = activeSessionId
    ? selectedCitationBySession[activeSessionId] ??
      ([...messages].reverse().find((m) => m.citation)?.citation || null)
    : null

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId
  }, [activeSessionId])

  // Revoke cached inspector audio blob URLs when leaving the page
  useEffect(() => {
    const cache = inspectorAudioCacheRef.current
    return () => {
      Object.values(cache).forEach((url) => URL.revokeObjectURL(url))
    }
  }, [])

  const stopInspectorPlayback = useCallback(() => {
    if (inspectorAudioRef.current) {
      inspectorAudioRef.current.pause()
    }
    setInspectorPlaying(false)
    setInspectorProgress(0)
  }, [])

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true)
    try {
      const list = await assistantService.listSessions()
      setSessions(list)
      if (list.length > 0 && !activeSessionIdRef.current) {
        const initial = meetingParam
          ? list.find((s) => s.scope === 'meeting' && s.meeting_id === meetingParam) || null
          : list[0]
        if (initial) {
          setActiveSessionId(initial.id)
          setScope(initial.scope === 'meeting' && initial.meeting_id ? 'meeting' : 'all')
          if (initial.meeting_id) {
            setSelectedMeetingId(initial.meeting_id)
          }
        }
      }
    } catch (err) {
      addToast({ title: 'Failed to load chat sessions', description: err.message, tone: 'error' })
    } finally {
      setLoadingSessions(false)
    }
  }, [addToast, meetingParam])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) loadSessions()
    })
    return () => {
      active = false
    }
  }, [loadSessions])

  useEffect(() => {
    let active = true
    if (!activeSessionId || messagesBySession[activeSessionId] !== undefined) {
      return () => {
        active = false
      }
    }

    const targetId = activeSessionId
    assistantService
      .getSessionMessages(targetId)
      .then((msgs) => {
        if (!active) return
        setMessagesBySession((prev) =>
          prev[targetId] !== undefined ? prev : { ...prev, [targetId]: msgs }
        )
      })
      .catch((err) => {
        if (active) {
          addToast({ title: 'Could not load chat history', description: err.message, tone: 'error' })
        }
      })

    return () => {
      active = false
    }
  }, [activeSessionId, messagesBySession, addToast])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, sending, activeSessionId])

  const startNewSession = async () => {
    try {
      const created = await assistantService.createSession({
        title: 'New Query Session',
        scope: scope === 'meeting' && scopedMeeting ? 'meeting' : 'all',
        meetingId: scopedMeeting?.id || null,
      })
      setSessions((prev) => [created, ...prev])
      setMessagesBySession((prev) => ({ ...prev, [created.id]: [] }))
      setDraftMessages([])
      setActiveSessionId(created.id)
    } catch (err) {
      addToast({ title: 'Could not create session', description: err.message, tone: 'error' })
    }
  }

  const handleDeleteSession = async (id, e) => {
    e.stopPropagation()
    try {
      await assistantService.deleteSession(id)
      setSessions((prev) => prev.filter((s) => s.id !== id))
      setMessagesBySession((prev) => {
        const next = { ...prev }
        delete next[id]
        return next
      })
      setSelectedCitationBySession((prev) => {
        const next = { ...prev }
        delete next[id]
        return next
      })
      if (activeSessionId === id) {
        stopInspectorPlayback()
        setActiveSessionId(null)
        setDraftMessages([])
      }
    } catch (err) {
      addToast({ title: 'Delete failed', description: err.message, tone: 'error' })
    }
  }

  const selectScope = (nextScope) => {
    setScope(nextScope)
    const activeSession = sessions.find((s) => s.id === activeSessionId)
    if (
      activeSession &&
      (activeSession.scope !== nextScope ||
        (nextScope === 'meeting' && activeSession.meeting_id !== (scopedMeeting?.id || null)))
    ) {
      stopInspectorPlayback()
      setActiveSessionId(null)
      setDraftMessages([])
    }
  }

  const handleMeetingScopeChange = (nextMeetingId) => {
    setSelectedMeetingId(nextMeetingId)
    setScope('meeting')
    const activeSession = sessions.find((s) => s.id === activeSessionId)
    if (activeSession && (activeSession.scope !== 'meeting' || activeSession.meeting_id !== nextMeetingId)) {
      stopInspectorPlayback()
      setActiveSessionId(null)
      setDraftMessages([])
    }
  }

  const handleSelectSession = (sess) => {
    stopInspectorPlayback()
    setActiveSessionId(sess.id)
    setScope(sess.scope === 'meeting' && sess.meeting_id ? 'meeting' : 'all')
    if (sess.meeting_id) {
      setSelectedMeetingId(sess.meeting_id)
    }
  }

  const sendMessage = async (textOverride) => {
    const text = (textOverride ?? input).trim()
    if (!text || sendingSessionId) return

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      text,
    }
    if (!textOverride) setInput('')

    let targetSessionId = activeSessionId
    if (!targetSessionId) {
      setDraftMessages([userMsg])
      setSendingSessionId('__creating__')
      try {
        const created = await assistantService.createSession({
          title: text.slice(0, 60),
          scope: scope === 'meeting' && scopedMeeting ? 'meeting' : 'all',
          meetingId: scopedMeeting?.id || null,
        })
        targetSessionId = created.id
        setSessions((prev) => [created, ...prev])
        setMessagesBySession((prev) => ({ ...prev, [created.id]: [userMsg] }))
        setDraftMessages([])
        setActiveSessionId(created.id)
        setSendingSessionId(created.id)
      } catch (err) {
        setDraftMessages([])
        setSendingSessionId(null)
        if (!textOverride) setInput(text)
        addToast({ title: 'Session error', description: err.message, tone: 'error' })
        return
      }
    } else {
      setMessagesBySession((prev) => ({
        ...prev,
        [targetSessionId]: [...(prev[targetSessionId] || []), userMsg],
      }))
      setSendingSessionId(targetSessionId)
    }

    try {
      const reply = await assistantService.sendSessionMessage(targetSessionId, text)
      setMessagesBySession((prev) => ({
        ...prev,
        [targetSessionId]: [...(prev[targetSessionId] || []), reply],
      }))
      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId && s.title === 'New Query Session'
            ? { ...s, title: text.slice(0, 80) }
            : s
        )
      )
      if (reply.citation) {
        setSelectedCitationBySession((prev) => ({ ...prev, [targetSessionId]: reply.citation }))
      }
    } catch (err) {
      setMessagesBySession((prev) => ({
        ...prev,
        [targetSessionId]: (prev[targetSessionId] || []).filter((m) => m.id !== userMsg.id),
      }))
      if (!textOverride) setInput(text)
      addToast({ title: 'RAG query failed', description: err.message, tone: 'error' })
    } finally {
      setSendingSessionId(null)
    }
  }

  const handleVoiceTurn = ({ transcript, answer, grounded, citations }) => {
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const userMsg = {
      id: `vu-${Date.now()}`,
      role: 'user',
      time: nowTime,
      text: transcript,
    }
    const normalizedCites = (citations || []).map((c) => ({
      meetingId: c.meeting_id,
      meetingTitle: c.meeting_title || 'Meeting Recording',
      segmentId: c.segment_id,
      timestamp: formatSeconds ? formatSeconds(c.start_time) : '00:00',
      seconds: Math.round(c.start_time || 0),
      startSeconds: Number(c.start_time || 0),
      endSeconds: Number(c.end_time || 0),
      segmentEnd: formatSeconds ? formatSeconds(c.end_time) : '00:00',
      speaker: c.speaker_label || 'Speaker',
      quote: `"${c.text}"`,
      verified: true,
    }))
    const aiMsg = {
      id: `va-${Date.now() + 1}`,
      role: 'assistant',
      time: nowTime,
      status: grounded
        ? 'verified'
        : (answer || '').trim() === 'This was not discussed in the recording.'
        ? 'not_discussed'
        : 'conversational',
      text: answer,
      citations: normalizedCites,
      citation: normalizedCites[0] || null,
    }

    if (activeSessionId) {
      setMessagesBySession((prev) => ({
        ...prev,
        [activeSessionId]: [...(prev[activeSessionId] || []), userMsg, aiMsg],
      }))
      if (aiMsg.citation) {
        setSelectedCitationBySession((prev) => ({ ...prev, [activeSessionId]: aiMsg.citation }))
      }
    } else {
      setDraftMessages((prev) => [...prev, userMsg, aiMsg])
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (e.nativeEvent?.isComposing) return
      if (
        lastCompositionEndAtRef.current !== null &&
        Math.abs(e.timeStamp - lastCompositionEndAtRef.current) < 50
      ) {
        return
      }
      sendMessage()
    }
  }

  const handleSpeakMessage = async (msg) => {
    if (speakingMsgId === msg.id && audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
      setSpeakingMsgId(null)
      return
    }
    stopInspectorPlayback()
    try {
      const blobUrl = await voiceService.streamAudioBlobUrl(msg.text)
      if (audioRef.current) {
        audioRef.current.src = blobUrl
        setSpeakingMsgId(msg.id)
        await audioRef.current.play()
      }
    } catch (err) {
      setSpeakingMsgId(null)
      addToast({ title: 'Cartesia TTS playback failed', description: err.message, tone: 'error' })
    }
  }

  const handleToggleInspectorPlayback = async () => {
    if (!selectedCitation?.meetingId) {
      addToast({ title: 'Audio unavailable', description: 'No meeting audio linked to this citation.', tone: 'warning' })
      return
    }
    const audio = inspectorAudioRef.current
    if (!audio) return

    if (inspectorPlaying) {
      audio.pause()
      setInspectorPlaying(false)
      return
    }

    // Stop any playing TTS reply
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
      setSpeakingMsgId(null)
    }

    const startSec = Number(selectedCitation.startSeconds ?? selectedCitation.seconds ?? 0)
    const endSec = Number(selectedCitation.endSeconds ?? 0)
    inspectorSegmentBoundsRef.current = { start: startSec, end: endSec }

    try {
      let blobUrl = inspectorAudioCacheRef.current[selectedCitation.meetingId]
      if (!blobUrl) {
        setInspectorLoadingAudio(true)
        blobUrl = await meetingsService.fetchMeetingAudioBlobUrl(selectedCitation.meetingId)
        inspectorAudioCacheRef.current[selectedCitation.meetingId] = blobUrl
      }

      if (audio.src !== blobUrl) {
        pendingInspectorSeekRef.current = startSec
        audio.src = blobUrl
        await new Promise((resolve) => {
          const onMeta = () => {
            audio.removeEventListener('loadedmetadata', onMeta)
            resolve()
          }
          audio.addEventListener('loadedmetadata', onMeta)
        })
      }

      const targetSec =
        audio.currentTime >= startSec && (endSec <= startSec || audio.currentTime < endSec)
          ? audio.currentTime
          : startSec
      audio.currentTime = Math.max(0, targetSec)
      pendingInspectorSeekRef.current = null
      await audio.play()
      setInspectorPlaying(true)
    } catch (err) {
      setInspectorPlaying(false)
      addToast({ title: 'Audio playback failed', description: err.message || 'Unable to play cited audio segment.', tone: 'error' })
    } finally {
      setInspectorLoadingAudio(false)
    }
  }

  const handleSeekInspector = (ratio) => {
    const audio = inspectorAudioRef.current
    if (!audio || !selectedCitation) return
    const startSec = Number(selectedCitation.startSeconds ?? selectedCitation.seconds ?? 0)
    const endSec = Number(selectedCitation.endSeconds ?? startSec + 6)
    const span = Math.max(1, endSec - startSec)
    const nextSec = startSec + ratio * span
    setInspectorProgress(ratio)
    if (audio.readyState >= 1) {
      audio.currentTime = Math.max(0, nextSec)
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-4 min-h-0 lg:overflow-hidden">
      <audio ref={audioRef} onEnded={() => setSpeakingMsgId(null)} className="hidden" />
      <audio
        ref={inspectorAudioRef}
        preload="metadata"
        className="hidden"
        onLoadedMetadata={(e) => {
          if (pendingInspectorSeekRef.current != null) {
            e.currentTarget.currentTime = Math.max(0, pendingInspectorSeekRef.current)
            pendingInspectorSeekRef.current = null
          }
        }}
        onTimeUpdate={(e) => {
          const { start, end } = inspectorSegmentBoundsRef.current
          const t = e.currentTarget.currentTime
          const span = end > start ? end - start : 6
          if (end > start && t >= end) {
            e.currentTarget.pause()
            setInspectorPlaying(false)
            setInspectorProgress(0)
            return
          }
          setInspectorProgress(Math.min(1, Math.max(0, (t - start) / span)))
        }}
        onPause={() => setInspectorPlaying(false)}
        onEnded={() => {
          setInspectorPlaying(false)
          setInspectorProgress(0)
        }}
      />
      <GlassCard secondary className="shrink-0 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <StatusBadge tone="green" dot>
            <span className="tn-font-mono">LANGCHAIN + QDRANT + GEMINI RAG</span>
          </StatusBadge>
          <span className="tn-font-mono text-[11px] text-[var(--text-muted)]">
            Grounded citations verified against PostgreSQL
          </span>
        </div>
      </GlassCard>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-4 items-stretch">
        {/* Left Panel */}
        <GlassCard className="lg:col-span-3 h-full min-h-0 p-4 flex flex-col gap-4 overflow-hidden">
          <div className="shrink-0 space-y-4">
            <button
              type="button"
              onClick={startNewSession}
              className="tn-btn-primary w-full justify-between text-xs py-2.5 px-3"
            >
              <span className="inline-flex items-center gap-2">
                <Plus className="h-4 w-4" />
                <span>New Query Session</span>
              </span>
            </button>

            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                Retrieval Corpus
              </div>
              <button
                type="button"
                disabled={!scopedMeeting}
                onClick={() => selectScope('meeting')}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs transition-colors ${
                  scope === 'meeting'
                    ? 'border-[var(--color-green-border)] bg-[var(--color-green-muted)] text-[var(--text-primary)] font-medium'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)]'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-green)] shrink-0" />
                  <span className="truncate">This Meeting Scope</span>
                </span>
              </button>
              {meetings.length > 0 && (
                <select
                  aria-label="Select meeting for RAG scope"
                  value={scopedMeeting?.id || ''}
                  onChange={(e) => handleMeetingScopeChange(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)] focus:border-[var(--color-purple)] focus:outline-none"
                >
                  {meetings.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => selectScope('all')}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs transition-colors ${
                  scope === 'all'
                    ? 'border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--text-primary)] font-medium'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)]'
                }`}
              >
                <span>All Workspace Meetings</span>
                <span className="rounded bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                  {meetings.length}
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-1 min-h-0 flex-col gap-2">
            <div className="shrink-0 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
              Recent Sessions
            </div>
            {loadingSessions ? (
              <p className="text-xs text-[var(--text-muted)]">Loading sessions...</p>
            ) : sessions.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No saved sessions yet.</p>
            ) : (
              <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto [scrollbar-gutter:stable] overscroll-contain pr-1">
                {sessions.map((sess) => {
                  const isActive = sess.id === activeSessionId
                  const sessMeeting = sess.meeting_id
                    ? meetings.find((m) => m.id === sess.meeting_id)?.title
                    : null
                  return (
                    <div
                      key={sess.id}
                      onClick={() => handleSelectSession(sess)}
                      className={`flex items-center justify-between gap-2 w-full rounded-xl border p-2.5 text-left cursor-pointer transition-colors ${
                        isActive
                          ? 'border-[var(--color-purple-border)] bg-[var(--color-purple-muted)]'
                          : 'border-transparent hover:bg-[var(--bg-card-secondary)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {sess.title}
                        </div>
                        <div className="truncate text-[10px] text-[var(--text-muted)]">
                          {sess.scope === 'meeting' && sessMeeting ? sessMeeting : sess.scope}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteSession(sess.id, e)}
                        aria-label="Delete chat session"
                        className="shrink-0 text-[var(--text-muted)] hover:text-[var(--color-error)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </GlassCard>

        {/* Center Chat Panel */}
        <GlassCard className="lg:col-span-6 h-full min-h-0 flex flex-col overflow-hidden">
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--color-purple)]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm font-semibold text-[var(--text-primary)]">
                  TalkNotes AI Assistant
                </h1>
                <p className="truncate text-[11px] text-[var(--text-muted)]">
                  Scoped to:{' '}
                  <span className="italic text-[var(--text-secondary)]">
                    {scope === 'meeting' && scopedMeeting
                      ? scopedMeeting.title
                      : 'All Workspace Recordings'}
                  </span>
                </p>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 space-y-4 overflow-y-auto [scrollbar-gutter:stable] overscroll-contain p-4 sm:p-5">
            {loadingSessionMessages ? (
              <div className="flex h-full min-h-[200px] items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--color-purple)]" />
                <span>Loading chat conversation...</span>
              </div>
            ) : messages.length === 0 && !sending ? (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center space-y-2.5 px-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--color-purple)]">
                  <Sparkles className="h-6 w-6" />
                </div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Ask anything grounded in your meeting transcripts
                </p>
                <p className="text-xs text-[var(--text-muted)] max-w-sm">
                  Answers use Qdrant vector retrieval + Gemini with exact timestamps, or clearly
                  report when a topic was not discussed.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[82%] rounded-2xl rounded-br-sm border border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] px-4 py-3 space-y-1.5 shadow-sm">
                        <div className="flex items-center justify-end gap-2 text-[10px] text-[var(--text-muted)]">
                          <span>You {msg.time ? `• ${msg.time}` : ''}</span>
                          <SpeakerAvatar
                            initials={user?.avatarInitials || 'TN'}
                            name={user?.name || 'User'}
                            src={user?.avatarUrl}
                            color="#9177FF"
                            size="xs"
                          />
                        </div>
                        <p className="whitespace-pre-wrap text-xs sm:text-sm leading-relaxed text-[var(--text-primary)]">
                          {msg.text}
                        </p>
                      </div>
                    </div>
                  )
                }

                const isVerified = msg.status === 'verified'
                const isRefusal = msg.status === 'not_discussed'

                return (
                  <div key={msg.id} className="flex justify-start">
                    <div
                      className={`w-full max-w-[94%] rounded-2xl rounded-bl-sm border p-4 space-y-3 shadow-sm transition-colors ${
                        isVerified
                          ? 'border-[var(--color-purple-border)] bg-gradient-to-br from-[var(--bg-card)] to-[var(--bg-card-secondary)]'
                          : isRefusal
                          ? 'border-[var(--border-strong)] bg-[var(--bg-card-secondary)]'
                          : 'border-[var(--color-cyan-border,var(--border-subtle))] bg-gradient-to-br from-[var(--bg-card)] to-[var(--bg-card-secondary)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]/70">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-lg text-white ${
                              isRefusal
                                ? 'bg-[var(--text-muted)]'
                                : 'bg-gradient-to-br from-[#7B61FF] to-[#5E43F3]'
                            }`}
                          >
                            {isRefusal ? (
                              <FileSearch className="h-3.5 w-3.5" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <span className="font-semibold text-[var(--text-primary)]">
                            TalkNotes Engine
                          </span>
                          {isVerified ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-green-muted)] border border-[var(--color-green-border)] px-2 py-0.5 tn-font-mono text-[10px] text-[var(--color-green)]">
                              • Verified Grounded
                            </span>
                          ) : isRefusal ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] px-2 py-0.5 tn-font-mono text-[10px] text-[var(--text-muted)]">
                              • Not Discussed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-purple-muted)] border border-[var(--color-purple-border)] px-2 py-0.5 tn-font-mono text-[10px] text-[var(--color-purple)]">
                              • Gemini Assistant
                            </span>
                          )}
                          {msg.time && (
                            <span className="text-[10px] text-[var(--text-muted)]">{msg.time}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSpeakMessage(msg)}
                            title={speakingMsgId === msg.id ? 'Stop speaking' : 'Listen via Cartesia TTS'}
                            aria-label={speakingMsgId === msg.id ? 'Stop speaking' : 'Listen via Cartesia TTS'}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--color-purple)]"
                          >
                            {speakingMsgId === msg.id ? (
                              <Square className="h-3.5 w-3.5 text-[var(--color-error)]" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <CopyButton text={msg.text} iconOnly label="Copy AI answer" />
                        </div>
                      </div>

                      <div className="whitespace-pre-wrap text-xs sm:text-[13.5px] leading-relaxed text-[var(--text-primary)]">
                        {msg.text}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
            {sending && (
              <div className="flex justify-start">
                <div className="w-full max-w-[85%] rounded-2xl rounded-bl-sm border border-[var(--color-purple-border)] bg-[var(--bg-card-secondary)] p-4 space-y-2.5 shadow-sm">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--color-purple)] text-white">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    </span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      TalkNotes Engine
                    </span>
                    <span className="tn-font-mono text-[10px] text-[var(--color-purple)] animate-pulse">
                      • Generating response...
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-2.5 w-3/4 rounded-full bg-[var(--border-subtle)] animate-pulse" />
                    <div className="h-2.5 w-1/2 rounded-full bg-[var(--border-subtle)] animate-pulse" />
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Querying Qdrant vector database with LangChain &amp; Gemini...
                  </p>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="shrink-0 border-t border-[var(--border-subtle)] p-3.5 bg-[var(--bg-card)]">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2.5 space-y-2 focus-within:border-[var(--color-purple)]">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                onCompositionEnd={(e) => {
                  lastCompositionEndAtRef.current = e.timeStamp
                }}
                placeholder="Ask anything about this meeting or all recordings..."
                aria-label="Ask AI Meeting Assistant"
                className="w-full resize-none bg-transparent text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setVoiceModalOpen(true)}
                  title="Ask with Voice AI"
                  aria-label="Ask with Voice AI"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--color-purple)]"
                >
                  <Mic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => sendMessage()}
                  disabled={!input.trim() || Boolean(sendingSessionId)}
                  className="tn-btn-primary text-xs py-1.5 px-3"
                >
                  {sending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>{sending ? 'Thinking...' : 'Send'}</span>
                </button>
              </div>
            </div>
          </div>
        </GlassCard>

        {/* Right Panel: Source Inspector */}
        <GlassCard className="lg:col-span-3 h-full min-h-0 p-4 flex flex-col gap-4 overflow-y-auto [scrollbar-gutter:stable] overscroll-contain">
          <div className="shrink-0 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Source Inspector</h2>
            <StatusBadge tone="cyan">Citation View</StatusBadge>
          </div>

          {!selectedCitation ? (
            <div className="flex flex-1 items-center justify-center text-center px-2">
              <p className="text-xs text-[var(--text-muted)]">
                Ask a question or click &ldquo;Inspect&rdquo; on a grounded citation to view
                transcript evidence and timestamp details here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3.5 space-y-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="tn-font-mono text-[var(--text-secondary)]">
                    [{selectedCitation.timestamp} - {selectedCitation.segmentEnd}]
                  </span>
                </div>
                <AudioWaveform
                  progress={inspectorProgress}
                  isPlaying={inspectorPlaying}
                  height={42}
                  barCount={24}
                  onSeek={handleSeekInspector}
                />
                <button
                  type="button"
                  disabled={inspectorLoadingAudio}
                  onClick={handleToggleInspectorPlayback}
                  className="tn-btn-secondary text-xs w-full justify-center"
                >
                  {inspectorLoadingAudio ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : inspectorPlaying ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  <span>{inspectorLoadingAudio ? 'Loading audio...' : selectedCitation.speaker}</span>
                </button>
              </div>

              <div className="rounded-xl border border-[var(--color-purple-border)] bg-[var(--bg-card-secondary)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                <p>
                  <strong className="text-[var(--color-purple)]">
                    [{selectedCitation.timestamp}] {selectedCitation.speaker}:
                  </strong>{' '}
                  {selectedCitation.quote}
                </p>
              </div>
            </div>
          )}
        </GlassCard>
      </div>

      <VoiceAssistantModal
        open={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        meetings={meetings}
        initialMeetingId={scope === 'meeting' && scopedMeeting ? scopedMeeting.id : ''}
        onVoiceTurn={handleVoiceTurn}
      />
    </div>
  )
}
