import { useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSearch,
  Mic,
  Paperclip,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import { AudioWaveform } from '../../components/audio/AudioWaveform'
import { CopyButton } from '../../components/common/CopyButton'
import { GlassCard } from '../../components/common/GlassCard'
import { SpeakerAvatar } from '../../components/common/SpeakerAvatar'
import { StatusBadge } from '../../components/common/StatusBadge'
import { useAuth, useMeetings, useToast } from '../../hooks/useAppState'
import { assistantService } from '../../services/assistantService'
import { INITIAL_ASSISTANT_SESSIONS } from '../../services/mockData'

const SUGGESTED_PROMPTS = [
  'What was discussed in this meeting?',
  'What budget did the client mention?',
  'Summarize Sarah’s SOC2 requirements',
]

export function AssistantPage() {
  const { user } = useAuth()
  const { meetings } = useMeetings()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const meetingParam = searchParams.get('meeting')
  const scopedMeeting = meetings.find((m) => m.id === meetingParam) || meetings[0]

  const [sessions, setSessions] = useState(INITIAL_ASSISTANT_SESSIONS)
  const [activeSessionId, setActiveSessionId] = useState(INITIAL_ASSISTANT_SESSIONS[0].id)
  const [scope, setScope] = useState('this') // 'this' | 'all'
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [inspectorPlaying, setInspectorPlaying] = useState(false)
  const [citationAudit, setCitationAudit] = useState(false)
  const [selectedCitation, setSelectedCitation] = useState(
    INITIAL_ASSISTANT_SESSIONS[0].messages[1].citation
  )
  const lastCompositionEndAtRef = useRef(null)

  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0]

  const startNewSession = () => {
    const newId = `sess-${Date.now()}`
    const newSess = {
      id: newId,
      title: 'New Inquiry Session',
      time: 'Just now',
      preview: 'Awaiting grounded audio query...',
      scope,
      messages: [],
    }
    setSessions((prev) => [newSess, ...prev])
    setActiveSessionId(newId)
  }

  const sendMessage = async (textOverride) => {
    const text = (textOverride ?? input).trim()
    if (!text || sending) return

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      text,
    }

    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              title: s.messages.length === 0 ? text.slice(0, 26) + (text.length > 26 ? '...' : '') : s.title,
              time: 'Just now',
              preview: text.slice(0, 32),
              messages: [...s.messages, userMsg],
            }
          : s
      )
    )
    if (!textOverride) setInput('')
    setSending(true)

    try {
      const reply = await assistantService.query({
        userId: user?.id || 'usr_alex_01',
        userName: user?.name || null,
        question: text,
        scope,
        meeting: scopedMeeting,
        meetings,
      })
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id ? { ...s, messages: [...s.messages, reply] } : s
        )
      )
      if (reply.citation) {
        setSelectedCitation(reply.citation)
      }
    } catch (err) {
      addToast({ title: 'Query failed', description: err.message, tone: 'error' })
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

  return (
    <div className="space-y-4">
      {/* Top Enclave Status Strip */}
      <GlassCard secondary className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <StatusBadge tone="green" dot>
            <span className="tn-font-mono">ZERO-RETENTION ENCLAVE ACTIVE</span>
          </StatusBadge>
          <span className="tn-font-mono text-[11px] text-[var(--text-muted)]">
            Latency: <strong className="text-[var(--text-primary)]">1.18s</strong> • RAG Context:{' '}
            <strong className="text-[var(--text-primary)]">48.2k tokens</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={startNewSession}
            className="tn-btn-secondary text-xs py-1 px-2.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Buffer</span>
          </button>
          <button
            type="button"
            onClick={() =>
              addToast({
                title: 'Synthesis exported',
                description: 'RAG transcript & citations copied to clipboard.',
                tone: 'success',
              })
            }
            className="tn-btn-secondary text-xs py-1 px-2.5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Synthesis</span>
          </button>
          <button
            type="button"
            onClick={() => setCitationAudit((a) => !a)}
            aria-pressed={citationAudit}
            title="Toggle citation audit view"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
      </GlassCard>

      {/* 3-Column Assistant Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left Panel: Sessions & Retrieval Corpus */}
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
              <kbd className="rounded bg-white/15 px-1.5 py-0.5 tn-font-mono text-[10px]">⌘N</kbd>
            </button>

            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                Retrieval Corpus
              </div>
              <button
                type="button"
                onClick={() => setScope('this')}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs transition-colors ${
                  scope === 'this'
                    ? 'border-[var(--color-green-border)] bg-[var(--color-green-muted)] text-[var(--text-primary)] font-medium'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-green)]" />
                  <span>This Meeting Scope</span>
                </span>
                <span className="text-[10px] text-[var(--color-green)]">Active</span>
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
                <span>All {meetings.length * 6} Workspace Reco...</span>
                <span className="rounded bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                  {meetings.length * 6}
                </span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                Recent Sessions
              </div>
              <div className="space-y-1.5">
                {sessions.map((sess) => {
                  const isActive = sess.id === activeSession.id
                  return (
                    <button
                      key={sess.id}
                      type="button"
                      onClick={() => setActiveSessionId(sess.id)}
                      className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                        isActive
                          ? 'border-[var(--color-purple-border)] bg-[var(--color-purple-muted)]'
                          : 'border-transparent hover:bg-[var(--bg-card-secondary)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {sess.title}
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                          {sess.time}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                        {sess.preview}
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--color-green-border)] bg-[var(--color-green-muted)] px-3 py-2 flex items-center justify-between text-xs">
            <span className="text-[var(--text-secondary)]">Model Health</span>
            <span className="font-semibold text-[var(--color-green)]">99.98% Accuracy</span>
          </div>
        </GlassCard>

        {/* Center Chat Panel */}
        <GlassCard className="lg:col-span-6 flex flex-col justify-between overflow-hidden">
          {/* Chat Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--color-purple)]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-sm font-semibold text-[var(--text-primary)]">
                    TalkNotes AI Assistant
                  </h1>
                  <span className="rounded bg-[var(--bg-card-secondary)] border border-[var(--border-subtle)] px-1.5 py-0.5 tn-font-mono text-[10px] text-[var(--color-green)]">
                    v3.5-RAG
                  </span>
                </div>
                <p className="truncate text-[11px] text-[var(--text-muted)]">
                  Scoped to:{' '}
                  <span className="italic text-[var(--text-secondary)]">
                    {scope === 'this' ? scopedMeeting.title : 'All Workspace Recordings'}
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCitationAudit((a) => !a)}
              className={`tn-btn-secondary text-xs py-1 px-2.5 ${
                citationAudit ? 'border-[var(--color-purple-border)] text-[var(--color-purple)]' : ''
              }`}
            >
              Citation Audit
            </button>
          </div>

          {/* Message Feed */}
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5 max-h-[540px]">
            {activeSession.messages.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Sparkles className="mx-auto h-8 w-8 text-[var(--color-purple)]" />
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Ask anything grounded in your meeting audio
                </p>
                <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                  Every answer includes verified speaker attribution, confidence scores, and
                  direct audio anchor citations.
                </p>
              </div>
            ) : (
              activeSession.messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-3 text-[10px] text-[var(--text-muted)]">
                          <span>You • {msg.time}</span>
                          <SpeakerAvatar
                            initials={user?.avatarInitials || 'AM'}
                            name={user?.name || 'Alex'}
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
                        <span>{msg.heading}</span>
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                        {msg.text}
                      </p>
                    </div>
                  )
                }

                const isUncertain = msg.status === 'uncertain'

                return (
                  <div
                    key={msg.id}
                    className={`rounded-2xl border p-4 space-y-3 ${
                      isUncertain
                        ? 'border-[rgba(245,184,107,0.35)] bg-[var(--color-warning-muted)]'
                        : 'border-[var(--color-purple-border)] bg-[var(--bg-card-secondary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-purple)] text-white">
                          <Sparkles className="h-3.5 w-3.5" />
                        </span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          TalkNotes Engine
                        </span>
                        <span
                          className={`tn-font-mono text-[11px] ${
                            isUncertain
                              ? 'text-[var(--color-warning)]'
                              : msg.status === 'conversational'
                              ? 'text-[var(--color-cyan)]'
                              : 'text-[var(--color-green)]'
                          }`}
                        >
                          {msg.status === 'conversational'
                            ? '• Assistant'
                            : `• Confidence ${msg.confidence}`}
                        </span>
                      </div>
                      <CopyButton text={msg.text} iconOnly label="Copy AI answer" />
                    </div>

                    {msg.heading && (
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-warning)]">
                        <AlertCircle className="h-3.5 w-3.5" />
                        <span>{msg.heading}</span>
                      </div>
                    )}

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
                            {msg.citation.verified ? 'Acoustic match verified' : 'Partial acoustic match'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedCitation(msg.citation)}
                            className="tn-btn-secondary text-[11px] py-1 px-2.5"
                          >
                            View Source [{msg.citation.timestamp}]
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })
            )}
            {sending && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3 text-xs text-[var(--text-muted)]">
                Searching vector chunks &amp; verifying acoustic citations...
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="border-t border-[var(--border-subtle)] p-3.5 space-y-2.5 bg-[var(--bg-card)]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--text-muted)]">Suggested:</span>
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--color-purple-border)] hover:text-[var(--text-primary)]"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2.5 space-y-2 focus-within:border-[var(--color-purple)]">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                onCompositionEnd={(e) => {
                  lastCompositionEndAtRef.current = e.timeStamp
                }}
                placeholder="Ask anything about this meeting or all recordings (strictly cited from audio)..."
                aria-label="Ask AI Meeting Assistant"
                className="w-full resize-none bg-transparent text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/voice')}
                    title="Switch to Voice Intelligence Session"
                    aria-label="Switch to Voice Intelligence Session"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--color-purple)]"
                  >
                    <Mic className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      addToast({
                        title: 'Context pinned',
                        description: `${scopedMeeting.title} attached to prompt.`,
                        tone: 'info',
                      })
                    }
                    title="Attach meeting context"
                    aria-label="Attach meeting context"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                  </button>
                  <StatusBadge tone="green" dot>
                    Gemini 2.5 Flash RAG
                  </StatusBadge>
                </div>

                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline text-[11px] text-[var(--text-muted)]">
                    Return ↵
                  </span>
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
          </div>
        </GlassCard>

        {/* Right Panel: Source Inspector */}
        <GlassCard className="lg:col-span-3 p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Source Inspector</h2>
            <StatusBadge tone="cyan">Real-Time Sync</StatusBadge>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3.5 space-y-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="tn-font-mono text-[var(--text-secondary)]">
                Segment #{selectedCitation?.timestamp || '39:50'} - #
                {selectedCitation?.segmentEnd || '40:24'}
              </span>
              <span className="font-semibold text-[var(--color-green)]">99.2% Conf</span>
            </div>

            <AudioWaveform progress={0.76} isPlaying={inspectorPlaying} height={42} barCount={26} />

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setInspectorPlaying((p) => !p)}
                aria-label={inspectorPlaying ? 'Pause source snippet' : 'Play source snippet'}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-purple)] text-white"
              >
                {inspectorPlaying ? (
                  <Pause className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                )}
              </button>
              <span className="tn-font-mono text-xs text-[var(--text-primary)]">
                00:{selectedCitation?.timestamp || '39:50'}{' '}
                <span className="text-[var(--text-muted)]">/ 00:52:14</span>
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
              Acoustic Identity
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SpeakerAvatar initials="DS" name="David S." color="#77C8FF" size="xs" />
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">David S.</div>
                  <div className="text-[10px] text-[var(--text-muted)]">42.4% audio presence</div>
                </div>
              </div>
              <span className="text-[11px] font-medium text-[var(--color-green)]">Verified</span>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SpeakerAvatar initials="PK" name="Priya K." color="#9177FF" size="xs" />
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">Priya K.</div>
                  <div className="text-[10px] text-[var(--text-muted)]">28.1% audio presence</div>
                </div>
              </div>
              <span className="text-[11px] font-medium text-[var(--color-green)]">Verified</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
              Transcript Excerpt
            </div>
            <div className="rounded-xl border border-[var(--color-purple-border)] bg-[var(--bg-card-secondary)] p-3 text-xs leading-relaxed text-[var(--text-secondary)] space-y-2">
              <p>
                <strong className="text-[var(--color-purple)]">
                  [{selectedCitation?.timestamp || '39:50'}] {selectedCitation?.speaker || 'David S.'}:
                </strong>{' '}
                {selectedCitation?.quote ||
                  '"Let\'s lock in the $45k pool for H100 inference instances right now."'}
              </p>
              <p className="text-[var(--text-muted)]">
                <strong>[40:08] Alex:</strong> &ldquo;Agreed. Priya, does that give you enough
                headroom?&rdquo;
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[var(--text-primary)]">Related Entities</span>
              <span className="text-[var(--text-muted)]">4 nodes</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['#H100-Compute', '#Sprint-44', '#Latency-1.2s', '#Diarization-v3'].map((node) => (
                <Link
                  key={node}
                  to={`/search?q=${encodeURIComponent(node.replace('#', ''))}`}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-2 py-1 text-[11px] text-[var(--color-cyan)] hover:border-[var(--color-purple-border)]"
                >
                  {node}
                </Link>
              ))}
            </div>
          </div>
        </GlassCard>
      </div>
    </div>
  )
}
