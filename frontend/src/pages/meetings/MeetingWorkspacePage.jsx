import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Gavel,
  Play,
  Plus,
  Search,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react'
import { AudioPlayer } from '../../components/audio/AudioPlayer'
import { CopyButton } from '../../components/common/CopyButton'
import { GlassCard } from '../../components/common/GlassCard'
import { Modal } from '../../components/common/Modal'
import { SpeakerAvatar } from '../../components/common/SpeakerAvatar'
import { StatusBadge } from '../../components/common/StatusBadge'
import { ActionItemCard } from '../../components/meetings/ActionItemCard'
import { DecisionCard } from '../../components/meetings/DecisionCard'
import { ExecutiveSummary } from '../../components/meetings/ExecutiveSummary'
import { TranscriptMessage } from '../../components/meetings/TranscriptMessage'
import { useMeetings, useToast } from '../../hooks/useAppState'

const TABS = [
  { id: 'overview', label: 'Overview', icon: FileText },
  { id: 'transcript', label: 'Transcript', icon: Sparkles },
  { id: 'actions', label: 'Action Items', icon: CheckCircle2 },
  { id: 'decisions', label: 'Decisions', icon: Gavel },
]

export function MeetingWorkspacePage() {
  const { id } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const {
    meetings,
    setSelectedMeetingId,
    toggleMeetingActionItem,
    updateMeetingActionItem,
    deleteMeetingActionItem,
    addMeetingActionItem,
  } = useMeetings()
  const { addToast } = useToast()

  const meeting = meetings.find((m) => m.id === id) || meetings[0]
  const initialTab = searchParams.get('tab') || 'overview'
  const [activeTab, setActiveTab] = useState(
    TABS.some((t) => t.id === initialTab) ? initialTab : 'overview'
  )
  const [currentSeconds, setCurrentSeconds] = useState(() => {
    const t = Number(searchParams.get('t'))
    return Number.isFinite(t) && t > 0 ? t : 875
  })
  const [transcriptQuery, setTranscriptQuery] = useState('')
  const [speakerFilter, setSpeakerFilter] = useState('all')
  const [shareOpen, setShareOpen] = useState(false)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [newTaskAssignee, setNewTaskAssignee] = useState('Alex M.')

  useEffect(() => {
    if (meeting?.id) setSelectedMeetingId(meeting.id)
  }, [meeting?.id, setSelectedMeetingId])

  const switchTab = (tabId) => {
    setActiveTab(tabId)
    setSearchParams({ tab: tabId })
  }

  const jumpToTimestamp = (secs) => {
    setCurrentSeconds(secs)
    addToast({
      title: 'Audio seeked',
      description: `Playback synced to ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`,
      tone: 'info',
      duration: 2000,
    })
  }

  const exportMarkdown = () => {
    const md = [
      `# ${meeting.title}`,
      `${meeting.dateLabel} • ${meeting.durationLabel}`,
      '',
      '## Executive Summary',
      meeting.executiveSummary,
      '',
      '## Action Items',
      ...meeting.actionItems.map((a) => `- [${a.completed ? 'x' : ' '}] ${a.title} (${a.assignee}, Due ${a.dueDate})`),
      '',
      '## Verified Decisions',
      ...meeting.decisions.map((d) => `- **${d.title}**: ${d.description} (${d.speaker} @ ${d.timestamp})`),
    ].join('\n')

    const blob = new Blob([md], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${meeting.id}-summary.md`
    a.click()
    URL.revokeObjectURL(url)
    addToast({ title: 'Summary exported', description: `${meeting.id}-summary.md downloaded.`, tone: 'success' })
  }

  const filteredTranscript = (meeting.transcript || []).filter((item) => {
    const matchesSpeaker = speakerFilter === 'all' || item.speakerId === speakerFilter
    const q = transcriptQuery.trim().toLowerCase()
    const matchesText = !q || item.text.toLowerCase().includes(q)
    return matchesSpeaker && matchesText
  })

  const activeSpeakerObj =
    meeting.speakers[Math.min(meeting.speakers.length - 1, Math.floor((currentSeconds / (meeting.durationSeconds || 2712)) * meeting.speakers.length))]

  const handleAddAction = (e) => {
    e.preventDefault()
    if (!newTaskTitle.trim()) return
    addMeetingActionItem(meeting.id, {
      title: newTaskTitle.trim(),
      assignee: newTaskAssignee,
    })
    setNewTaskTitle('')
    addToast({ title: 'Action item added', tone: 'success' })
  }

  return (
    <div className="space-y-5">
      {/* Meeting Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link to="/meetings" className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
              Meetings
            </Link>
            <span className="text-[var(--text-muted)]">&rsaquo;</span>
            <StatusBadge tone="purple">{meeting.categoryBadge}</StatusBadge>
            <span className="tn-font-mono text-[11px] text-[var(--text-muted)]">
              UUID: {meeting.id}
            </span>
            <StatusBadge tone="green" dot>
              {meeting.status} • {meeting.accuracy}
            </StatusBadge>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            {meeting.title}
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              {meeting.dateLabel}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              {meeting.durationLabel}
            </span>
            <span className="inline-flex items-center gap-2">
              <Users className="h-3.5 w-3.5 text-[var(--color-green)]" />
              <span>
                {meeting.speakers.length} Speakers (
                {meeting.speakers.map((s) => s.shortName).join(', ')})
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setShareOpen(true)} className="tn-btn-secondary text-xs">
            <Share2 className="h-3.5 w-3.5" />
            <span>Share Workspace</span>
          </button>
          <button type="button" onClick={exportMarkdown} className="tn-btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" />
            <span>Export Summary</span>
          </button>
          <button
            type="button"
            onClick={() => navigate(`/assistant?meeting=${meeting.id}`)}
            className="tn-btn-primary text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Ask AI about this meeting</span>
          </button>
        </div>
      </div>

      {/* Audio Player */}
      <AudioPlayer
        durationSeconds={meeting.durationSeconds || 2712}
        currentSeconds={currentSeconds}
        onTimeChange={setCurrentSeconds}
        speakers={meeting.speakers}
        audioUrl={meeting.audioUrl}
        activeSpeakerHint={activeSpeakerObj ? `${activeSpeakerObj.name} speaking` : undefined}
      />

      {/* Tabs Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div role="tablist" aria-label="Meeting workspace sections" className="flex items-center gap-1.5 overflow-x-auto">
          {TABS.map((tab) => {
            const Icon = tab.icon
            const selected = activeTab === tab.id
            const count =
              tab.id === 'actions'
                ? meeting.actionItems.length
                : tab.id === 'decisions'
                ? meeting.decisions.length
                : tab.id === 'transcript'
                ? `${meeting.transcript.length} segments`
                : null

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={selected}
                onClick={() => switchTab(tab.id)}
                className={`relative inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors ${
                  selected
                    ? 'bg-[var(--color-purple)] text-white shadow-[0_4px_14px_rgba(145,119,255,0.3)]'
                    : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {count !== null && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                      selected ? 'bg-white/20 text-white' : 'bg-[var(--bg-card-secondary)] text-[var(--text-muted)]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <span>Live diarization:</span>
          <StatusBadge tone="green" dot>
            Whisper v3 Turbo Engine
          </StatusBadge>
        </div>
      </div>

      {/* OVERVIEW TAB */}
      <div role="tabpanel" aria-labelledby="tab-overview" hidden={activeTab !== 'overview'} className="space-y-5">
        <ExecutiveSummary meeting={meeting} />

        {/* 4 Metric Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <GlassCard className="p-4 space-y-2">
            <div className="text-[11px] text-[var(--text-muted)]">Speaker Dominance</div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-bold text-[var(--text-primary)]">
                {meeting.metrics?.speakerDominance?.value || '38.4%'}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                {meeting.metrics?.speakerDominance?.detail}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[var(--bg-card-secondary)] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#9177FF] to-[#45D6AD]"
                style={{ width: `${meeting.metrics?.speakerDominance?.progress || 38.4}%` }}
              />
            </div>
          </GlassCard>

          <GlassCard className="p-4 space-y-1">
            <div className="text-[11px] text-[var(--text-muted)]">Action Item Conversion</div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-bold text-[var(--text-primary)]">
                {meeting.metrics?.actionConversion?.value || `${meeting.actionItems.length} Items`}
              </span>
              <span className="text-xs font-medium text-[var(--color-green)]">
                {meeting.metrics?.actionConversion?.detail}
              </span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {meeting.metrics?.actionConversion?.sub}
            </div>
          </GlassCard>

          <GlassCard className="p-4 space-y-1">
            <div className="text-[11px] text-[var(--text-muted)]">Consensus Confidence</div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-bold text-[var(--text-primary)]">
                {meeting.metrics?.consensusConfidence?.value || '94.8%'}
              </span>
              <span className="text-xs font-medium text-[var(--color-purple)]">
                {meeting.metrics?.consensusConfidence?.detail}
              </span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {meeting.metrics?.consensusConfidence?.sub}
            </div>
          </GlassCard>

          <GlassCard className="p-4 space-y-1">
            <div className="text-[11px] text-[var(--text-muted)]">Pacing &amp; Cadence</div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-bold text-[var(--text-primary)]">
                {meeting.metrics?.pacingCadence?.value || '148 wpm'}
              </span>
              <span className="text-xs font-medium text-[var(--color-green)]">
                {meeting.metrics?.pacingCadence?.detail}
              </span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {meeting.metrics?.pacingCadence?.sub}
            </div>
          </GlassCard>
        </div>

        {/* Bottom 2-Column Overview Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left 7 cols: Key Discussion Points + Active Excerpt */}
          <div className="xl:col-span-7 space-y-5">
            <GlassCard className="p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Key Discussion Points
                </h2>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Click timestamp to seek audio
                </span>
              </div>

              <div className="space-y-3">
                {(meeting.discussionPoints || []).map((dp) => (
                  <div
                    key={dp.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4 space-y-2 hover:border-[var(--border-strong)] transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => jumpToTimestamp(dp.seconds)}
                          className="rounded-md bg-[var(--color-purple-muted)] border border-[var(--color-purple-border)] px-2 py-0.5 tn-font-mono text-[11px] font-semibold text-[var(--color-purple)] hover:bg-[var(--color-purple)] hover:text-white transition-colors"
                        >
                          [{dp.timestamp}]
                        </button>
                        <h3 className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                          {dp.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => jumpToTimestamp(dp.seconds)}
                        aria-label={`Play from ${dp.timestamp}`}
                        className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--color-purple)]"
                      >
                        <Play className="h-3 w-3 fill-current" />
                      </button>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{dp.body}</p>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {dp.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5 text-[10px] text-[var(--color-green)]"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>

            {meeting.transcript?.[2] && (
              <GlassCard className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Active Transcript Excerpt
                  </h2>
                  <button
                    type="button"
                    onClick={() => switchTab('transcript')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-purple)] hover:underline"
                  >
                    <span>View Full Transcript</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <TranscriptMessage
                  item={meeting.transcript[2]}
                  speaker={meeting.speakers.find((s) => s.id === meeting.transcript[2].speakerId)}
                  isActive
                  onJump={jumpToTimestamp}
                />
              </GlassCard>
            )}
          </div>

          {/* Right 5 cols: Speaker Share + Action Items + Verified Decisions */}
          <div className="xl:col-span-5 space-y-5">
            <GlassCard className="p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Speaker Share</h2>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {meeting.speakers.length} participants
                </span>
              </div>
              <div className="space-y-3">
                {meeting.speakers.map((sp) => (
                  <div key={sp.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text-primary)]">{sp.name}</span>
                      <span className="tn-font-mono text-[11px] text-[var(--text-muted)]">
                        {sp.share}% ({sp.duration})
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-card-secondary)]">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${sp.share}%`, backgroundColor: sp.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>

            <GlassCard className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Action Items</h2>
                <button
                  type="button"
                  onClick={() => switchTab('actions')}
                  className="text-xs text-[var(--color-purple)] hover:underline"
                >
                  View All ({meeting.actionItems.length})
                </button>
              </div>
              <div className="space-y-2.5">
                {meeting.actionItems.slice(0, 3).map((item) => (
                  <ActionItemCard
                    key={item.id}
                    item={item}
                    onToggle={(aid) => toggleMeetingActionItem(meeting.id, aid)}
                    onUpdate={(aid, patch) => updateMeetingActionItem(meeting.id, aid, patch)}
                    onDelete={(aid) => deleteMeetingActionItem(meeting.id, aid)}
                  />
                ))}
              </div>
            </GlassCard>

            <GlassCard className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Verified Decisions
                </h2>
                <button
                  type="button"
                  onClick={() => switchTab('decisions')}
                  className="text-xs text-[var(--color-purple)] hover:underline"
                >
                  View Details ({meeting.decisions.length})
                </button>
              </div>
              <div className="space-y-2.5">
                {meeting.decisions.slice(0, 2).map((dec) => (
                  <DecisionCard key={dec.id} decision={dec} onJump={jumpToTimestamp} />
                ))}
              </div>
            </GlassCard>
          </div>
        </div>
      </div>

      {/* TRANSCRIPT TAB */}
      <div role="tabpanel" aria-labelledby="tab-transcript" hidden={activeTab !== 'transcript'} className="space-y-4">
        <GlassCard className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={transcriptQuery}
              onChange={(e) => setTranscriptQuery(e.target.value)}
              placeholder="Search within meeting transcript..."
              aria-label="Search within transcript"
              className="tn-input pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSpeakerFilter('all')}
              className={`rounded-lg border px-2.5 py-1 text-xs ${
                speakerFilter === 'all'
                  ? 'border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--text-primary)] font-medium'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)]'
              }`}
            >
              All Speakers
            </button>
            {meeting.speakers.map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => setSpeakerFilter(sp.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                  speakerFilter === sp.id
                    ? 'border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--text-primary)] font-medium'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)]'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: sp.color }} />
                <span>{sp.shortName}</span>
              </button>
            ))}
          </div>
        </GlassCard>

        <div className="space-y-3">
          {filteredTranscript.map((item) => (
            <TranscriptMessage
              key={item.id}
              item={item}
              speaker={meeting.speakers.find((s) => s.id === item.speakerId)}
              isActive={Math.abs(item.seconds - currentSeconds) < 35}
              onJump={jumpToTimestamp}
            />
          ))}
        </div>
      </div>

      {/* ACTION ITEMS TAB */}
      <div role="tabpanel" aria-labelledby="tab-actions" hidden={activeTab !== 'actions'} className="space-y-4">
        <GlassCard className="p-4">
          <form onSubmit={handleAddAction} className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="Add new action item from this meeting..."
              aria-label="New action item description"
              className="tn-input flex-1 min-w-[220px]"
            />
            <select
              value={newTaskAssignee}
              onChange={(e) => setNewTaskAssignee(e.target.value)}
              aria-label="Assign to speaker"
              className="tn-input w-auto"
            >
              {meeting.speakers.map((s) => (
                <option key={s.id} value={s.shortName}>
                  {s.name}
                </option>
              ))}
            </select>
            <button type="submit" className="tn-btn-primary text-xs">
              <Plus className="h-3.5 w-3.5" />
              <span>Add Task</span>
            </button>
          </form>
        </GlassCard>

        <div className="space-y-2.5">
          {meeting.actionItems.map((item) => (
            <ActionItemCard
              key={item.id}
              item={item}
              onToggle={(aid) => toggleMeetingActionItem(meeting.id, aid)}
              onUpdate={(aid, patch) => updateMeetingActionItem(meeting.id, aid, patch)}
              onDelete={(aid) => deleteMeetingActionItem(meeting.id, aid)}
            />
          ))}
        </div>
      </div>

      {/* DECISIONS TAB */}
      <div role="tabpanel" aria-labelledby="tab-decisions" hidden={activeTab !== 'decisions'} className="space-y-3">
        {meeting.decisions.map((dec) => (
          <DecisionCard key={dec.id} decision={dec} onJump={jumpToTimestamp} />
        ))}
      </div>

      {/* Share Workspace Modal */}
      <Modal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="Share Meeting Workspace"
        subtitle={meeting.title}
        footer={
          <button type="button" onClick={() => setShareOpen(false)} className="tn-btn-primary text-xs">
            Done
          </button>
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)]">
            Only authenticated members of your TalkNotes AI enterprise domain can open this link.
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={window.location.href}
              className="tn-input tn-font-mono text-xs"
              aria-label="Workspace URL"
            />
            <CopyButton text={window.location.href} label="Copy Link" />
          </div>
          <div className="flex items-center gap-2 pt-1">
            {meeting.speakers.map((s) => (
              <SpeakerAvatar key={s.id} initials={s.initials} name={s.name} color={s.color} size="sm" />
            ))}
          </div>
        </div>
      </Modal>
    </div>
  )
}
