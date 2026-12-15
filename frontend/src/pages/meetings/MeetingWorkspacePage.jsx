import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Gavel,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react'
import { AudioPlayer } from '../../components/audio/AudioPlayer'
import { GlassCard } from '../../components/common/GlassCard'
import { Modal } from '../../components/common/Modal'
import { StatusBadge } from '../../components/common/StatusBadge'
import { ActionItemCard } from '../../components/meetings/ActionItemCard'
import { DecisionCard } from '../../components/meetings/DecisionCard'
import { ExecutiveSummary } from '../../components/meetings/ExecutiveSummary'
import { TranscriptMessage } from '../../components/meetings/TranscriptMessage'
import { useMeetings, useToast } from '../../hooks/useAppState'
import { meetingsService } from '../../services/meetingsService'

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
  const { setSelectedMeetingId, refreshMeetings } = useMeetings()
  const { addToast } = useToast()

  const [meeting, setMeeting] = useState(null)
  const [audioPlaybackUrl, setAudioPlaybackUrl] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exportingFormat, setExportingFormat] = useState('')
  const [regenConfirmOpen, setRegenConfirmOpen] = useState(false)
  const [regeneratingSummary, setRegeneratingSummary] = useState(false)
  const [reprocessConfirmOpen, setReprocessConfirmOpen] = useState(false)
  const [reprocessing, setReprocessing] = useState(false)

  const initialTab = searchParams.get('tab') || 'overview'
  const [activeTab, setActiveTab] = useState(
    TABS.some((t) => t.id === initialTab) ? initialTab : 'overview'
  )
  const [currentSeconds, setCurrentSeconds] = useState(() => {
    const t = Number(searchParams.get('t'))
    return Number.isFinite(t) && t > 0 ? t : 0
  })
  const [transcriptQuery, setTranscriptQuery] = useState('')
  const [speakerFilter, setSpeakerFilter] = useState('all')

  const loadWorkspace = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError('')
    try {
      const ws = await meetingsService.getMeetingWorkspace(id)
      setMeeting(ws)
      setSelectedMeetingId(ws.id)
    } catch (err) {
      setError(err.message || 'Unable to load meeting workspace.')
    } finally {
      setLoading(false)
    }
  }, [id, setSelectedMeetingId])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) loadWorkspace()
    })
    return () => {
      active = false
    }
  }, [loadWorkspace])

  const refreshAudioUrl = useCallback(async () => {
    if (!id) return null
    try {
      const signed = await meetingsService.getMeetingAudioSignedUrl(id)
      if (signed?.signed_url) {
        setAudioPlaybackUrl(signed.signed_url)
        return signed
      }
    } catch {
      // Fallback for legacy unmigrated local audio files
      try {
        const blobUrl = await meetingsService.fetchMeetingAudioBlobUrl(id)
        setAudioPlaybackUrl(blobUrl)
        return { signed_url: blobUrl, isBlob: true }
      } catch {
        setAudioPlaybackUrl(null)
      }
    }
    return null
  }, [id])

  useEffect(() => {
    if (!id) return undefined
    let active = true
    let refreshTimer = null
    let localBlobUrl = null

    const loadUrl = async () => {
      const res = await refreshAudioUrl()
      if (!active || !res) return
      if (res.isBlob) {
        localBlobUrl = res.signed_url
        return
      }
      const ttlMs = Math.max(60000, ((res.expires_in || 900) - 60) * 1000)
      refreshTimer = window.setTimeout(() => {
        if (active) loadUrl()
      }, ttlMs)
    }

    loadUrl()

    return () => {
      active = false
      if (refreshTimer) window.clearTimeout(refreshTimer)
      if (localBlobUrl) URL.revokeObjectURL(localBlobUrl)
    }
  }, [id, refreshAudioUrl])

  const switchTab = (tabId) => {
    setActiveTab(tabId)
    setSearchParams({ tab: tabId })
  }

  const jumpToTimestamp = (secs) => {
    setCurrentSeconds(secs)
    addToast({
      title: 'Audio position synced',
      description: `Seeked to ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`,
      tone: 'info',
      duration: 2000,
    })
  }

  const handleExport = async (fmt = 'pdf') => {
    if (!meeting) return
    setExportingFormat(fmt)
    try {
      const safeStem = meeting.title.slice(0, 40)
      await meetingsService.exportDocument(meeting.id, fmt, `${safeStem}.${fmt}`)
      addToast({ title: `${fmt.toUpperCase()} Report downloaded`, tone: 'success' })
    } catch (err) {
      addToast({ title: `${fmt.toUpperCase()} export failed`, description: err.message, tone: 'error' })
    } finally {
      setExportingFormat('')
    }
  }

  const handleToggleAction = async (actionId) => {
    const item = meeting.actionItems.find((a) => a.id === actionId)
    if (!item) return
    try {
      await meetingsService.updateActionItem(actionId, { completed: !item.completed })
      await loadWorkspace()
    } catch (err) {
      addToast({ title: 'Update failed', description: err.message, tone: 'error' })
    }
  }

  const handleUpdateAction = async (actionId, patch) => {
    try {
      await meetingsService.updateActionItem(actionId, patch)
      await loadWorkspace()
      addToast({ title: 'Action item updated', tone: 'success' })
    } catch (err) {
      addToast({ title: 'Update failed', description: err.message, tone: 'error' })
    }
  }

  const handleDeleteMeeting = async () => {
    if (!meeting) return
    try {
      await meetingsService.deleteMeeting(meeting.id)
      await refreshMeetings()
      addToast({ title: 'Meeting deleted', tone: 'info' })
      navigate('/meetings')
    } catch (err) {
      addToast({ title: 'Delete failed', description: err.message, tone: 'error' })
    }
  }

  if (loading) {
    return (
      <GlassCard className="p-10 text-center text-xs text-[var(--text-muted)]">
        Loading meeting workspace...
      </GlassCard>
    )
  }

  if (error || !meeting) {
    return (
      <GlassCard className="p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-[var(--color-error)]">{error || 'Meeting not found'}</p>
        <Link to="/meetings" className="tn-btn-secondary text-xs inline-flex">
          Back to All Meetings
        </Link>
      </GlassCard>
    )
  }

  const filteredTranscript = (meeting.transcript || []).filter((item) => {
    const matchesSpeaker = speakerFilter === 'all' || item.speakerId === speakerFilter
    const q = transcriptQuery.trim().toLowerCase()
    const matchesText = !q || item.text.toLowerCase().includes(q)
    return matchesSpeaker && matchesText
  })

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link to="/meetings" className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
              Meetings
            </Link>
            <span className="text-[var(--text-muted)]">&rsaquo;</span>
            <StatusBadge tone="purple">{meeting.categoryBadge}</StatusBadge>
            <span className="tn-font-mono text-[11px] text-[var(--text-muted)]">
              ID: {meeting.id}
            </span>
            <StatusBadge tone={meeting.status === 'completed' ? 'green' : 'warning'} dot>
              {meeting.status}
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
              <span>{meeting.speakers.length} Speakers</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReprocessConfirmOpen(true)}
            className="tn-btn-secondary text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Reprocess</span>
          </button>
          {['pdf', 'docx', 'txt'].map((fmt) => (
            <button
              key={fmt}
              type="button"
              disabled={Boolean(exportingFormat)}
              onClick={() => handleExport(fmt)}
              className="tn-btn-secondary text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {exportingFormat === fmt ? `Exporting ${fmt.toUpperCase()}...` : `Export ${fmt.toUpperCase()}`}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => navigate(`/assistant?meeting=${meeting.id}`)}
            className="tn-btn-primary text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Ask AI about this meeting</span>
          </button>
          <button
            type="button"
            onClick={handleDeleteMeeting}
            aria-label="Delete meeting"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] text-[var(--color-error)]"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Audio Player */}
      <AudioPlayer
        audioUrl={audioPlaybackUrl}
        durationSeconds={meeting.durationSeconds || 0}
        currentSeconds={currentSeconds}
        onTimeChange={setCurrentSeconds}
        speakers={meeting.speakers}
        onAudioError={refreshAudioUrl}
      />

      {/* Tabs */}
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
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors ${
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

        <button
          type="button"
          onClick={() => setRegenConfirmOpen(true)}
          className="tn-btn-secondary text-xs py-1.5"
        >
          <Sparkles className="h-3.5 w-3.5 text-[var(--color-purple)]" />
          <span>Regenerate Summary</span>
        </button>
      </div>

      {/* OVERVIEW TAB */}
      <div role="tabpanel" aria-labelledby="tab-overview" hidden={activeTab !== 'overview'} className="space-y-5">
        <ExecutiveSummary meeting={meeting} />

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-7 space-y-4">
            <GlassCard className="p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Decisions &amp; Evidence
              </h2>
              {meeting.decisions.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No decisions extracted yet.</p>
              ) : (
                meeting.decisions.map((dec) => (
                  <DecisionCard key={dec.id} decision={dec} onJump={jumpToTimestamp} />
                ))
              )}
            </GlassCard>
          </div>

          <div className="xl:col-span-5 space-y-4">
            <GlassCard className="p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Speaker Share</h2>
              {meeting.speakers.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No speakers identified yet.</p>
              ) : (
                meeting.speakers.map((sp) => (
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
                ))
              )}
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
              placeholder="Search within transcript..."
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

        {filteredTranscript.length === 0 ? (
          <GlassCard className="p-8 text-center text-xs text-[var(--text-muted)]">
            No transcript segments available yet.
          </GlassCard>
        ) : (
          <div className="space-y-3">
            {filteredTranscript.map((item) => (
              <TranscriptMessage
                key={item.id}
                item={item}
                speaker={meeting.speakers.find((s) => s.id === item.speakerId)}
                isActive={Math.abs(item.seconds - currentSeconds) < 15}
                onJump={jumpToTimestamp}
              />
            ))}
          </div>
        )}
      </div>

      {/* ACTION ITEMS TAB */}
      <div role="tabpanel" aria-labelledby="tab-actions" hidden={activeTab !== 'actions'} className="space-y-2.5">
        {meeting.actionItems.length === 0 ? (
          <GlassCard className="p-8 text-center text-xs text-[var(--text-muted)]">
            No action items extracted for this meeting.
          </GlassCard>
        ) : (
          meeting.actionItems.map((item) => (
            <ActionItemCard
              key={item.id}
              item={item}
              onToggle={handleToggleAction}
              onUpdate={handleUpdateAction}
              onDelete={() =>
                addToast({ title: 'Edit or mark completed directly', tone: 'info' })
              }
            />
          ))
        )}
      </div>

      {/* DECISIONS TAB */}
      <div role="tabpanel" aria-labelledby="tab-decisions" hidden={activeTab !== 'decisions'} className="space-y-3">
        {meeting.decisions.length === 0 ? (
          <GlassCard className="p-8 text-center text-xs text-[var(--text-muted)]">
            No decisions extracted for this meeting.
          </GlassCard>
        ) : (
          meeting.decisions.map((dec) => (
            <DecisionCard key={dec.id} decision={dec} onJump={jumpToTimestamp} />
          ))
        )}
      </div>

      <Modal
        open={regenConfirmOpen}
        onClose={() => {
          if (!regeneratingSummary) setRegenConfirmOpen(false)
        }}
        title="Regenerate Executive Summary?"
        subtitle={`This will overwrite the existing summary for "${meeting.title}".`}
        footer={
          <>
            <button
              type="button"
              autoFocus
              disabled={regeneratingSummary}
              onClick={() => setRegenConfirmOpen(false)}
              className="tn-btn-secondary text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={regeneratingSummary}
              onClick={async () => {
                setRegeneratingSummary(true)
                try {
                  await meetingsService.generateSummary(meeting.id)
                  setRegenConfirmOpen(false)
                  addToast({ title: 'Summary regenerated', tone: 'success' })
                  await loadWorkspace()
                } catch (err) {
                  addToast({
                    title: 'Summary generation failed',
                    description: err.message,
                    tone: 'error',
                  })
                } finally {
                  setRegeneratingSummary(false)
                }
              }}
              className="tn-btn-primary text-xs"
            >
              {regeneratingSummary ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{regeneratingSummary ? 'Regenerating...' : 'Regenerate Summary'}</span>
            </button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          TalkNotes AI will re-analyze the transcript segments for this recording to create a fresh
          5-point executive summary and executive overview.
        </p>
      </Modal>
      <Modal
        open={reprocessConfirmOpen}
        onClose={() => {
          if (!reprocessing) setReprocessConfirmOpen(false)
        }}
        title="Reprocess Meeting Pipeline?"
        subtitle={`This will re-run transcription, AI synthesis, and vector indexing for "${meeting.title}".`}
        footer={
          <>
            <button
              type="button"
              autoFocus
              disabled={reprocessing}
              onClick={() => setReprocessConfirmOpen(false)}
              className="tn-btn-secondary text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={reprocessing}
              onClick={async () => {
                setReprocessing(true)
                try {
                  await meetingsService.reprocessTranscript(meeting.id)
                  setReprocessConfirmOpen(false)
                  addToast({ title: 'Transcript reprocessing queued', tone: 'info' })
                  await loadWorkspace()
                } catch (err) {
                  addToast({ title: 'Reprocess failed', description: err.message, tone: 'error' })
                } finally {
                  setReprocessing(false)
                }
              }}
              className="tn-btn-primary text-xs"
            >
              {reprocessing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>{reprocessing ? 'Queueing...' : 'Confirm Reprocess'}</span>
            </button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          TalkNotes AI will re-transcribe the audio recording, regenerate the summary, action
          items, and decisions, and refresh Qdrant embeddings. Existing extracted results will be
          replaced.
        </p>
      </Modal>
    </div>
  )
}
