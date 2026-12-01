import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts'
import {
  AlertTriangle,
  ArrowUpRight,
  AudioLines,
  CheckCircle2,
  Clock,
  Filter,
  FolderOpen,
  Link2,
  MessageSquareText,
  Radio,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Zap,
} from 'lucide-react'
import { GlassCard } from '../../components/common/GlassCard'
import { Modal } from '../../components/common/Modal'
import { StatCard } from '../../components/common/StatCard'
import { StatusBadge } from '../../components/common/StatusBadge'
import { MeetingCard } from '../../components/meetings/MeetingCard'
import { useAuth, useMeetings, useToast } from '../../hooks/useAppState'
import { EXECUTIVE_SYNTHESIS_CARDS } from '../../services/mockData'

const PIPELINE_RING_DATA = [
  { name: 'Completed', value: 24, color: '#45D6AD' },
  { name: 'Processing', value: 1, color: '#9177FF' },
  { name: 'Failed', value: 0.01, color: '#334155' },
]

export function DashboardPage() {
  const { user } = useAuth()
  const { meetings, pendingActions, togglePendingAction } = useMeetings()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const fileInputRef = useRef(null)

  const [dragOver, setDragOver] = useState(false)
  const [presets, setPresets] = useState({
    multiSpeaker: true,
    execSummaries: true,
    highVelocity: true,
  })
  const [sortLatest, setSortLatest] = useState(true)
  const [filterCompletedOnly, setFilterCompletedOnly] = useState(false)
  const [cloudModalOpen, setCloudModalOpen] = useState(false)
  const [cloudUrl, setCloudUrl] = useState('')
  const [briefModalOpen, setBriefModalOpen] = useState(false)

  const firstName = (user?.name || 'Alex Morgan').split(' ')[0]

  const displayedMeetings = [...meetings]
    .filter((m) => (filterCompletedOnly ? m.status === 'Completed' : true))
    .sort((a, b) => (sortLatest ? 0 : a.title.localeCompare(b.title)))

  const handleSelectedFile = (file) => {
    if (!file) return
    addToast({
      title: 'Audio queued for ingestion',
      description: `${file.name} loaded into synthesis pipeline.`,
      tone: 'success',
    })
    navigate('/upload', { state: { preloadedFile: file } })
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    handleSelectedFile(file)
  }

  return (
    <div className="space-y-6">
      {/* Welcome Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
              Good morning, {firstName} 👋
            </h1>
            <StatusBadge tone="purple">{user?.tier || 'Pro Tier'}</StatusBadge>
          </div>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Here&apos;s what your team discussed and decided across{' '}
            <strong className="text-[var(--text-primary)]">{meetings.length * 6} meetings</strong>{' '}
            this week. All audio pipelines indexed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/voice')}
            className="tn-btn-secondary"
          >
            <Radio className="h-4 w-4 text-[var(--color-green)]" />
            <span>Join Live Meeting</span>
          </button>
          <Link to="/upload" className="tn-btn-primary">
            <Upload className="h-4 w-4" />
            <span>Upload Recording</span>
          </Link>
        </div>
      </div>

      {/* 4 Stats Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Meetings"
          value="24"
          icon={<MessageSquareText className="h-4 w-4 text-[var(--color-purple)]" />}
          badge={<StatusBadge tone="green">↗ +14% vs last wk</StatusBadge>}
          progress={68}
          accentColor="#9177FF"
        />

        <StatCard
          label="Recording Volume"
          value="38.5 hrs"
          subValue="Avg 42m / session"
          icon={<Clock className="h-4 w-4 text-[var(--color-cyan)]" />}
          footerLeft={<span className="text-[var(--color-green)]">• 2.4 hrs recorded today</span>}
        />

        <StatCard
          label="Action Items"
          value="48"
          subValue="total"
          icon={<CheckCircle2 className="h-4 w-4 text-[var(--color-green)]" />}
          badge={<span className="text-xs font-semibold text-[var(--color-green)]">71% resolved</span>}
          footerLeft="34 completed"
          footerRight="14 pending"
        />

        <StatCard
          label="Urgent Attention"
          value="14"
          icon={<AlertTriangle className="h-4 w-4 text-[var(--color-error)]" />}
          badge={<StatusBadge tone="error">2 Due Today</StatusBadge>}
          footerLeft={<span className="text-[var(--color-error)]">• 3 High Priority</span>}
          footerRight="11 Normal"
        />
      </div>

      {/* Main 2-Column Dashboard Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left 8 Columns */}
        <div className="xl:col-span-8 space-y-5">
          {/* Quick Audio Transcription */}
          <GlassCard className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--color-purple)]">
                  <Upload className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Quick Audio Transcription
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Drop local call recordings, Zoom stems, or dictations for instant diarization
                  </p>
                </div>
              </div>
              <span className="tn-font-mono text-[11px] text-[var(--text-muted)] shrink-0">
                Max 500MB
              </span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                dragOver
                  ? 'border-[var(--color-purple)] bg-[var(--color-purple-muted)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".mp3,.wav,.m4a,.flac,audio/*"
                className="sr-only"
                onChange={(e) => handleSelectedFile(e.target.files?.[0])}
              />
              <div className="flex flex-col items-center gap-2.5">
                <div className="flex items-center gap-3">
                  <AudioLines className="h-7 w-7 text-[var(--color-purple)]" />
                  <div className="text-left">
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      Drag and drop audio file here
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Supports: MP3, WAV, M4A, FLAC
                    </div>
                  </div>
                </div>

                <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="tn-btn-secondary text-xs py-1.5"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>Browse Files</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCloudModalOpen(true)}
                    className="text-xs text-[var(--text-muted)] hover:text-[var(--color-purple)] inline-flex items-center gap-1"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>or paste a cloud link (Google Drive, Loom)</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="text-[var(--text-muted)] mr-1">Quick preset:</span>
              <button
                type="button"
                onClick={() => setPresets((p) => ({ ...p, multiSpeaker: !p.multiSpeaker }))}
                className={`rounded-lg border px-2.5 py-1 transition-colors ${
                  presets.multiSpeaker
                    ? 'border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-muted)]'
                }`}
              >
                English (US) • Multi-Speaker
              </button>
              <button
                type="button"
                onClick={() => setPresets((p) => ({ ...p, execSummaries: !p.execSummaries }))}
                className={`rounded-lg border px-2.5 py-1 transition-colors ${
                  presets.execSummaries
                    ? 'border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-muted)]'
                }`}
              >
                Executive Summaries
              </button>
              <button
                type="button"
                onClick={() => setPresets((p) => ({ ...p, highVelocity: !p.highVelocity }))}
                className={`rounded-lg border px-2.5 py-1 transition-colors ${
                  presets.highVelocity
                    ? 'border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-muted)]'
                }`}
              >
                High-Velocity Mode
              </button>
            </div>
          </GlassCard>

          {/* Recent Meetings */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Recent Meetings
                </h2>
                <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
                  24 recorded
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilterCompletedOnly((f) => !f)}
                  aria-pressed={filterCompletedOnly}
                  title="Filter completed meetings"
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                    filterCompletedOnly
                      ? 'border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--color-purple)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Filter className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSortLatest((s) => !s)}
                  title="Toggle sort order"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {displayedMeetings.map((meeting, idx) => (
                <MeetingCard key={meeting.id} meeting={meeting} expanded={idx === 0} />
              ))}
            </div>
          </div>
        </div>

        {/* Right 4 Columns */}
        <div className="xl:col-span-4 space-y-5">
          {/* Pending Actions */}
          <GlassCard className="p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[var(--color-purple)]" />
                Pending Actions
              </h2>
              <StatusBadge tone="error">4 Due Soon</StatusBadge>
            </div>

            <div className="space-y-2.5">
              {pendingActions.map((item) => (
                <label
                  key={item.id}
                  className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3 cursor-pointer hover:border-[var(--border-strong)] transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={item.completed}
                    onChange={() => togglePendingAction(item.id)}
                    className="mt-0.5 h-4 w-4 rounded border-[var(--border-strong)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-xs font-medium ${
                        item.completed
                          ? 'line-through text-[var(--text-muted)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.title}
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                      <span>
                        • {item.owner} &nbsp; {item.due}
                      </span>
                      <StatusBadge tone={item.priority === 'HIGH' ? 'error' : 'cyan'}>
                        {item.priority}
                      </StatusBadge>
                    </div>
                  </div>
                </label>
              ))}
            </div>

            <Link
              to="/meetings/rec_8f99d10?tab=actions"
              className="block w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] py-2 text-center text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            >
              View all 14 pending action items →
            </Link>
          </GlassCard>

          {/* Pipeline Overview Donut */}
          <GlassCard className="p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Pipeline Overview</h2>
              <span className="text-[11px] font-medium text-[var(--color-green)]">
                • 99.8% Accuracy
              </span>
            </div>

            <div className="flex items-center gap-4">
              <div className="relative h-28 w-28 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={PIPELINE_RING_DATA}
                      dataKey="value"
                      innerRadius={36}
                      outerRadius={48}
                      startAngle={90}
                      endAngle={-270}
                      stroke="none"
                    >
                      {PIPELINE_RING_DATA.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-lg font-bold text-[var(--text-primary)] leading-none">25</span>
                  <span className="text-[9px] uppercase tracking-wider text-[var(--text-muted)] mt-0.5">
                    Jobs
                  </span>
                </div>
              </div>

              <div className="flex-1 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--color-green)]" />
                    24 Completed
                  </span>
                  <span className="tn-font-mono text-[var(--text-primary)]">96%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--color-purple)]" />
                    1 Processing
                  </span>
                  <span className="tn-font-mono text-[var(--text-primary)]">4%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--text-muted)]" />
                    0 Failed
                  </span>
                  <span className="tn-font-mono text-[var(--text-muted)]">0%</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
              <span>Engine: TalkNotes Ultra-Whisper v4</span>
              <span className="text-[var(--color-green)]">Latency &lt; 1.2s</span>
            </div>
          </GlassCard>

          {/* Executive Synthesis */}
          <GlassCard className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--color-purple)]" />
                Executive Synthesis
              </h2>
              <span className="text-[11px] text-[var(--text-muted)]">Today</span>
            </div>

            <div className="space-y-2.5">
              {EXECUTIVE_SYNTHESIS_CARDS.map((card) => (
                <GlassCard key={card.id} secondary className="p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    {card.tone === 'green' && <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-green)]" />}
                    {card.tone === 'purple' && <Zap className="h-3.5 w-3.5 text-[var(--color-purple)]" />}
                    {card.tone === 'cyan' && <Clock className="h-3.5 w-3.5 text-[var(--color-cyan)]" />}
                    <span>{card.title}:</span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{card.text}</p>
                </GlassCard>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setBriefModalOpen(true)}
              className="tn-btn-secondary w-full text-xs py-2"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--color-purple)]" />
              <span>Generate Executive Weekly Brief</span>
            </button>
          </GlassCard>
        </div>
      </div>

      {/* Paste Cloud Link Modal */}
      <Modal
        open={cloudModalOpen}
        onClose={() => setCloudModalOpen(false)}
        title="Import Cloud Recording"
        subtitle="Paste a Google Drive, Loom, or Zoom cloud recording link"
        footer={
          <>
            <button type="button" onClick={() => setCloudModalOpen(false)} className="tn-btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setCloudModalOpen(false)
                addToast({
                  title: 'Cloud stream queued',
                  description: cloudUrl || 'Loom/Drive media staged in Upload Pipeline.',
                  tone: 'success',
                })
                navigate('/upload')
              }}
              className="tn-btn-primary"
            >
              Import to Pipeline
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <label htmlFor="cloud-url-input" className="block text-xs font-medium text-[var(--text-secondary)]">
            Recording URL
          </label>
          <input
            id="cloud-url-input"
            type="url"
            value={cloudUrl}
            onChange={(e) => setCloudUrl(e.target.value)}
            placeholder="https://drive.google.com/file/d/..."
            className="tn-input"
            autoFocus
          />
        </div>
      </Modal>

      {/* Executive Weekly Brief Modal */}
      <Modal
        open={briefModalOpen}
        onClose={() => setBriefModalOpen(false)}
        title="Executive Weekly Brief"
        subtitle="Synthesized across 24 indexed meetings • Zero-Retention Enclave"
        footer={
          <>
            <button type="button" onClick={() => setBriefModalOpen(false)} className="tn-btn-secondary">
              Close
            </button>
            <Link to="/assistant" onClick={() => setBriefModalOpen(false)} className="tn-btn-primary">
              <span>Explore in AI Assistant</span>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </>
        }
      >
        <div className="space-y-3 text-xs text-[var(--text-secondary)] leading-relaxed">
          <p>
            <strong className="text-[var(--text-primary)]">1. Product Velocity:</strong> Q3 Autonomous
            Meeting Agent code freeze locked for Nov 10 with closed beta opening Nov 15 to 20 tier-1
            workspaces.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">2. Infrastructure &amp; Cost:</strong> $45,000/mo
            H100 burst compute approved alongside edge WebAssembly VAD benchmarking (-40% compute target).
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">3. Enterprise Commercials:</strong> Acme Corp
            $180k ARR 3-year expansion accepted pending final SOC2 Type II signoff.
          </p>
        </div>
      </Modal>
    </div>
  )
}
