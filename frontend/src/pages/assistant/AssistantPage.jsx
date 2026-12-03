import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  FileSearch,
  Mic,
  Pause,
  Play,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react'
import { AudioWaveform } from '../../components/audio/AudioWaveform'
import { CopyButton } from '../../components/common/CopyButton'
import { GlassCard } from '../../components/common/GlassCard'
import { SpeakerAvatar } from '../../components/common/SpeakerAvatar'
import { StatusBadge } from '../../components/common/StatusBadge'
import { useAuth, useMeetings, useToast } from '../../hooks/useAppState'
import { assistantService } from '../../services/assistantService'
import { voiceService } from '../../services/voiceService'

export function AssistantPage() {
  const { user } = useAuth()
  const { meetings } = useMeetings()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const meetingParam = searchParams.get('meeting')
  const scopedMeeting = meetings.find((m) => m.id === meetingParam) || meetings[0] || null

  const [sessions, setSessions] = useState([])
  const [activeSessionId, setActiveSessionId] = useState(null)
  const [messages, setMessages] = useState([])
  const [scope, setScope] = useState(meetingParam ? 'meeting' : 'all')
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [loadingSessions, setLoadingSessions] = useState(true)
  const [inspectorPlaying, setInspectorPlaying] = useState(false)
  const [selectedCitation, setSelectedCitation] = useState(null)
  const [speakingMsgId, setSpeakingMsgId] = useState(null)
  const audioRef = useRef(null)
  const lastCompositionEndAtRef = useRef(null)

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true)
    try {
      const list = await assistantService.listSessions()
      setSessions(list)
      if (list.length > 0) {
        setActiveSessionId((prev) => prev || list[0].id)
      }
    } catch (err) {
      addToast({ title: 'Failed to load chat sessions', description: err.message, tone: 'error' })
    } finally {
      setLoadingSessions(false)
    }
  }, [addToast])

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
    if (!activeSessionId) {
      Promise.resolve().then(() => {
        if (active) setMessages([])
      })
      return () => {
        active = false
      }
    }
    assistantService
      .getSessionMessages(activeSessionId)
      .then((msgs) => {
        if (!active) return
        setMessages(msgs)
        const withCite = [...msgs].reverse().find((m) => m.citation)
        if (withCite) setSelectedCitation(withCite.citation)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [activeSessionId])

  const startNewSession = async () => {
    try {
      const created = await assistantService.createSession({
        title: 'New Query Session',
        scope: scope === 'meeting' && scopedMeeting ? 'meeting' : 'all',
        meetingId: scopedMeeting?.id || null,
      })
      setSessions((prev) => [created, ...prev])
      setActiveSessionId(created.id)
      setMessages([])
      setSelectedCitation(null)
    } catch (err) {
      addToast({ title: 'Could not create session', description: err.message, tone: 'error' })
    }
  }

  const handleDeleteSession = async (id, e) => {
    e.stopPropagation()
    try {
      await assistantService.deleteSession(id)
      setSessions((prev) => prev.filter((s) => s.id !== id))
      if (activeSessionId === id) {
        setActiveSessionId(null)
        setMessages([])
      }
    } catch (err) {
      addToast({ title: 'Delete failed', description: err.message, tone: 'error' })
    }
  }

  const sendMessage = async (textOverride) => {
    const text = (textOverride ?? input).trim()
    if (!text || sending) return

    let targetSessionId = activeSessionId
    if (!targetSessionId) {
      try {
        const created = await assistantService.createSession({
          title: text.slice(0, 60),
          scope: scope === 'meeting' && scopedMeeting ? 'meeting' : 'all',
          meetingId: scopedMeeting?.id || null,
        })
        setSessions((prev) => [created, ...prev])
        targetSessionId = created.id
        setActiveSessionId(created.id)
      } catch (err) {
        addToast({ title: 'Session error', description: err.message, tone: 'error' })
        return
      }
    }

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      text,
    }
    setMessages((prev) => [...prev, userMsg])
    if (!textOverride) setInput('')
    setSending(true)

    try {
      const reply = await assistantService.sendSessionMessage(targetSessionId, text)
      setMessages((prev) => [...prev, reply])
      if (reply.citation) setSelectedCitation(reply.citation)
    } catch (err) {
      addToast({ title: 'RAG query failed', description: err.message, tone: 'error' })
    } finally {
      setSending(false)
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

  return (
    <div className="space-y-4">
      <audio ref={audioRef} onEnded={() => setSpeakingMsgId(null)} className="hidden" />
      <GlassCard secondary className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <StatusBadge tone="green" dot>
            <span className="tn-font-mono">CHROMADB + OLLAMA RAG</span>
          </StatusBadge>
          <span className="tn-font-mono text-[11px] text-[var(--text-muted)]">
            Grounded citations verified against PostgreSQL
          </span>
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left Panel */}
        <GlassCard className="lg:col-span-3 p-4 flex flex-col justify-between gap-4">
          <div className="space-y-4">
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
                onClick={() => setScope('meeting')}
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
              <button
                type="button"
                onClick={() => setScope('all')}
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

            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                Recent Sessions
              </div>
              {loadingSessions ? (
                <p className="text-xs text-[var(--text-muted)]">Loading sessions...</p>
              ) : sessions.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No saved sessions yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {sessions.map((sess) => {
                    const isActive = sess.id === activeSessionId
                    return (
                      <div
                        key={sess.id}
                        onClick={() => setActiveSessionId(sess.id)}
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
                          <div className="text-[10px] text-[var(--text-muted)]">{sess.scope}</div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteSession(sess.id, e)}
                          aria-label="Delete chat session"
                          className="text-[var(--text-muted)] hover:text-[var(--color-error)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </GlassCard>

        {/* Center Chat Panel */}
        <GlassCard className="lg:col-span-6 flex flex-col justify-between overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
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

          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5 max-h-[540px]">
            {messages.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Sparkles className="mx-auto h-8 w-8 text-[var(--color-purple)]" />
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Ask anything grounded in your meeting transcripts
                </p>
                <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                  Answers return exact segment citations and timestamps, or explicitly report when
                  a topic was not discussed.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-3 text-[10px] text-[var(--text-muted)]">
                          <span>You {msg.time ? `• ${msg.time}` : ''}</span>
                          <SpeakerAvatar
                            initials={user?.avatarInitials || 'TN'}
                            name={user?.name || 'User'}
                            color="#9177FF"
                            size="xs"
                          />
                        </div>
                        <p className="text-xs sm:text-sm text-[var(--text-primary)]">{msg.text}</p>
                      </div>
                    </div>
                  )
                }

                if (msg.status === 'not_discussed') {
                  return (
                    <div
                      key={msg.id}
                      className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card-secondary)] p-4 space-y-2"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        <FileSearch className="h-4 w-4 text-[var(--color-cyan)]" />
                        <span>{msg.text}</span>
                      </div>
                    </div>
                  )
                }

                return (
                  <div
                    key={msg.id}
                    className="rounded-2xl border border-[var(--color-purple-border)] bg-[var(--bg-card-secondary)] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-purple)] text-white">
                          <Sparkles className="h-3.5 w-3.5" />
                        </span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          TalkNotes Engine
                        </span>
                        <span className="tn-font-mono text-[11px] text-[var(--color-green)]">
                          • Verified Grounded
                        </span>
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

                    <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-primary)]">
                      {msg.text}
                    </p>

                    {msg.citation && (
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-purple)]">
                            <Mic className="h-3.5 w-3.5" />
                            Audio Anchor Citation
                          </span>
                          <span className="text-[var(--text-muted)]">
                            • {msg.citation.meetingTitle}
                          </span>
                          <span className="rounded bg-[var(--bg-card)] px-1.5 py-0.5 tn-font-mono text-[10px] text-[var(--color-cyan)]">
                            [{msg.citation.timestamp}]
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-[var(--color-cyan)]">
                          • Speaker: {msg.citation.speaker}
                        </div>
                        <p className="text-xs italic text-[var(--text-secondary)]">
                          {msg.citation.quote}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-green)]">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Verified against transcript
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedCitation(msg.citation)}
                              className="tn-btn-secondary text-[11px] py-1 px-2.5"
                            >
                              Inspect
                            </button>
                            {msg.citation.meetingId && (
                              <Link
                                to={`/meetings/${msg.citation.meetingId}?tab=transcript&t=${msg.citation.seconds}`}
                                className="tn-btn-secondary text-[11px] py-1 px-2.5"
                              >
                                Open Segment [{msg.citation.timestamp}]
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })
            )}
            {sending && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3 text-xs text-[var(--text-muted)]">
                Querying ChromaDB vector store and Ollama...
              </div>
            )}
          </div>

          <div className="border-t border-[var(--border-subtle)] p-3.5 bg-[var(--bg-card)]">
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
                  onClick={() => navigate('/voice')}
                  title="Switch to Voice AI"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--color-purple)]"
                >
                  <Mic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => sendMessage()}
                  disabled={!input.trim() || sending}
                  className="tn-btn-primary text-xs py-1.5 px-3"
                >
                  <span>Send</span>
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </GlassCard>

        {/* Right Panel: Source Inspector */}
        <GlassCard className="lg:col-span-3 p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Source Inspector</h2>
            <StatusBadge tone="cyan">Citation View</StatusBadge>
          </div>

          {!selectedCitation ? (
            <p className="text-xs text-[var(--text-muted)]">
              Ask a question or click &ldquo;Inspect&rdquo; on a grounded citation to view transcript
              evidence and timestamp details here.
            </p>
          ) : (
            <>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3.5 space-y-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="tn-font-mono text-[var(--text-secondary)]">
                    [{selectedCitation.timestamp} - {selectedCitation.segmentEnd}]
                  </span>
                </div>
                <AudioWaveform progress={0.5} isPlaying={inspectorPlaying} height={42} barCount={24} />
                <button
                  type="button"
                  onClick={() => setInspectorPlaying((p) => !p)}
                  className="tn-btn-secondary text-xs w-full justify-center"
                >
                  {inspectorPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{selectedCitation.speaker}</span>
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
            </>
          )}
        </GlassCard>
      </div>
    </div>
  )
}
