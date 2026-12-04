import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts'
import {
  AlertTriangle,
  AudioLines,
  CheckCircle2,
  Clock,
  ExternalLink,
  Filter,
  FolderOpen,
  Globe,
  Loader2,
  MessageSquareText,
  Play,
  Search,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import { CopyButton } from '../../components/common/CopyButton'
import { GlassCard } from '../../components/common/GlassCard'
import { SelectField } from '../../components/common/SelectField'
import { StatCard } from '../../components/common/StatCard'
import { StatusBadge } from '../../components/common/StatusBadge'
import { MeetingCard } from '../../components/meetings/MeetingCard'
import { useAuth, useMeetings, useToast } from '../../hooks/useAppState'
import { searchService } from '../../services/searchService'

const SEARCH_CATEGORIES = [
  { id: 'all', label: 'All Results' },
  { id: 'transcripts', label: 'Transcripts' },
  { id: 'titles', label: 'Meetings' },
]

export function DashboardPage() {
  const { user } = useAuth()
  const { meetings, pendingActions, stats, loading, error, togglePendingAction } = useMeetings()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const fileInputRef = useRef(null)
  const searchInputRef = useRef(null)

  const [dragOver, setDragOver] = useState(false)
  const [sortLatest, setSortLatest] = useState(true)
  const [filterCompletedOnly, setFilterCompletedOnly] = useState(false)

  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '')
  const [searchCategory, setSearchCategory] = useState('all')
  const [searchLanguage, setSearchLanguage] = useState('all')
  const [searchResults, setSearchResults] = useState([])
  const [searchTotal, setSearchTotal] = useState(0)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')

  useEffect(() => {
    if (searchParams.get('focusSearch') === '1') {
      searchInputRef.current?.focus()
      const next = new URLSearchParams(searchParams)
      next.delete('focusSearch')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  useEffect(() => {
    const trimmed = searchQuery.trim()
    if (!trimmed) {
      return
    }
    let active = true
    const timer = window.setTimeout(() => {
      if (!active) return
      setSearching(true)
      setSearchError('')
      searchService
        .search({ query: trimmed, category: searchCategory, language: searchLanguage })
        .then((res) => {
          if (!active) return
          setSearchResults(res.results)
          setSearchTotal(res.totalMatches)
        })
        .catch((err) => {
          if (active) setSearchError(err.message || 'Search failed.')
        })
        .finally(() => {
          if (active) setSearching(false)
        })
    }, 220)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [searchQuery, searchCategory, searchLanguage])

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    const trimmed = searchQuery.trim()
    if (!trimmed) {
      setSearchResults([])
      setSearchTotal(0)
      setSearchError('')
      return
    }
    setSearching(true)
    setSearchError('')
    searchService
      .search({ query: trimmed, category: searchCategory, language: searchLanguage })
      .then((res) => {
        setSearchResults(res.results)
        setSearchTotal(res.totalMatches)
      })
      .catch((err) => {
        setSearchError(err.message || 'Search failed.')
      })
      .finally(() => {
        setSearching(false)
      })
  }

  const firstName = (user?.name || 'there').split(' ')[0]

  const totalMeetings = stats?.total_meetings ?? meetings.length
  const completedMeetings = stats?.completed_meetings ?? meetings.filter((m) => m.status === 'completed').length
  const processingMeetings = stats?.processing_meetings ?? 0
  const failedMeetings = stats?.failed_meetings ?? 0
  const totalHrs = ((stats?.total_duration_seconds ?? 0) / 3600).toFixed(1)
  const totalActions = stats?.total_action_items ?? pendingActions.length
  const completedActions = stats?.completed_action_items ?? 0
  const pendingCount = stats?.pending_action_items ?? pendingActions.length
  const actionPct = totalActions > 0 ? Math.round((completedActions / totalActions) * 100) : 0

  const ringData =
    totalMeetings > 0
      ? [
          { name: 'Completed', value: completedMeetings, color: '#45D6AD' },
          { name: 'Processing', value: processingMeetings, color: '#9177FF' },
          { name: 'Failed', value: failedMeetings, color: '#FF7777' },
        ]
      : [{ name: 'Empty', value: 1, color: '#334155' }]

  const displayedMeetings = [...meetings]
    .filter((m) => (filterCompletedOnly ? m.status === 'completed' : true))
    .sort((a, b) => (sortLatest ? 0 : a.title.localeCompare(b.title)))

  const handleSelectedFile = (file) => {
    if (!file) return
    addToast({
      title: 'Audio selected',
      description: `Opening upload pipeline for ${file.name}.`,
      tone: 'info',
    })
    navigate('/upload', { state: { preloadedFile: file } })
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    handleSelectedFile(e.dataTransfer.files?.[0])
  }

  return (
    <div className="space-y-6">
      {/* Welcome Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
              Welcome, {firstName}
            </h1>
            <StatusBadge tone="purple">{user?.tier || 'Pro Tier'}</StatusBadge>
          </div>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            {totalMeetings > 0
              ? `Tracking ${totalMeetings} recorded meetings and ${totalActions} extracted action items.`
              : 'Upload your first meeting recording to generate timestamped transcripts, summaries, and RAG embeddings.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/upload" className="tn-btn-primary">
            <Upload className="h-4 w-4" />
            <span>Upload Recording</span>
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] px-4 py-3 text-xs text-[var(--color-error)]"
        >
          {error}
        </div>
      )}

      {/* Global Search Box */}
      <GlassCard className="p-4 space-y-3">
        <search>
          <form onSubmit={handleSearchSubmit} className="space-y-3">
            <label htmlFor="dashboard-global-search" className="sr-only">
              Global search across meeting titles, summaries, and transcripts
            </label>
            <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[var(--color-purple-border)] bg-[var(--bg-input)] px-3.5 py-2 focus-within:border-[var(--color-purple)]">
              <Search className="h-4 w-4 text-[var(--color-purple)] shrink-0" />
              <input
                ref={searchInputRef}
                id="dashboard-global-search"
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value
                  setSearchQuery(val)
                  if (!val.trim()) {
                    setSearchResults([])
                    setSearchTotal(0)
                    setSearchError('')
                    setSearching(false)
                  }
                }}
                placeholder="Global search across meeting titles, summaries, and spoken transcripts... (Ctrl+K)"
                className="min-w-0 flex-1 bg-transparent text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('')
                    setSearchResults([])
                    setSearchTotal(0)
                    setSearchError('')
                    setSearching(false)
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3 w-3" />
                  <span>Clear</span>
                </button>
              )}
              <button type="submit" className="tn-btn-primary text-xs py-1.5 px-3 shrink-0">
                {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                <span>Search</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {SEARCH_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSearchCategory(cat.id)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      searchCategory === cat.id
                        ? 'border-transparent bg-[var(--color-purple)] text-white'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <SelectField
                icon={Globe}
                size="sm"
                name="search_language"
                value={searchLanguage}
                onChange={(e) => setSearchLanguage(e.target.value)}
                aria-label="Global search language filter"
              >
                <option value="all">All Languages</option>
                <option value="en">English (en)</option>
                <option value="hi">Hindi (hi)</option>
                <option value="mr">Marathi (mr)</option>
              </SelectField>
            </div>
          </form>
        </search>

        {searchError && (
          <div
            role="alert"
            className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] px-3 py-2 text-xs text-[var(--color-error)]"
          >
            {searchError}
          </div>
        )}

        {searchQuery.trim() && (
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {searching ? 'Searching PostgreSQL...' : `${searchTotal} global matches`}
            </div>

            {!searching && searchResults.length === 0 ? (
              <p className="py-3 text-xs text-[var(--text-muted)]">
                No matching meetings or transcript excerpts found for &ldquo;{searchQuery.trim()}&rdquo;.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto [scrollbar-gutter:stable] overscroll-contain pr-1">
                {searchResults.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3 space-y-2 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <StatusBadge tone={item.categoryKey === 'transcripts' ? 'cyan' : 'purple'}>
                            {item.category}
                          </StatusBadge>
                          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {item.meetingTitle}
                          </span>
                        </div>
                        <span className="shrink-0 text-[10px] text-[var(--text-muted)]">{item.date}</span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{item.excerpt}</p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[var(--text-muted)]">
                      <span>
                        {item.speaker} • <span className="tn-font-mono">{item.timestamp}</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <CopyButton
                          text={`> ${item.excerpt}\n— ${item.speaker} (${item.timestamp})`}
                          iconOnly
                          label="Copy excerpt"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              item.ctaType === 'audio'
                                ? `/meetings/${item.meetingId}?tab=transcript&t=${item.seconds}`
                                : `/meetings/${item.meetingId}`
                            )
                          }
                          className="tn-btn-secondary text-[11px] py-1 px-2"
                        >
                          {item.ctaType === 'audio' ? (
                            <Play className="h-3 w-3" />
                          ) : (
                            <ExternalLink className="h-3 w-3" />
                          )}
                          <span>{item.ctaLabel}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </GlassCard>

      {/* 4 Stats Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Meetings"
          value={String(totalMeetings)}
          icon={<MessageSquareText className="h-4 w-4 text-[var(--color-purple)]" />}
          badge={<StatusBadge tone="green">{completedMeetings} completed</StatusBadge>}
          progress={totalMeetings > 0 ? Math.round((completedMeetings / totalMeetings) * 100) : 0}
          accentColor="#9177FF"
        />

        <StatCard
          label="Recording Volume"
          value={`${totalHrs} hrs`}
          subValue={`${stats?.total_decisions ?? 0} decisions`}
          icon={<Clock className="h-4 w-4 text-[var(--color-cyan)]" />}
          footerLeft={<span className="text-[var(--color-green)]">PostgreSQL indexed</span>}
        />

        <StatCard
          label="Action Items"
          value={String(totalActions)}
          subValue="total"
          icon={<CheckCircle2 className="h-4 w-4 text-[var(--color-green)]" />}
          badge={<span className="text-xs font-semibold text-[var(--color-green)]">{actionPct}% resolved</span>}
          footerLeft={`${completedActions} completed`}
          footerRight={`${pendingCount} pending`}
        />

        <StatCard
          label="Pipeline Queue"
          value={String(processingMeetings + failedMeetings)}
          icon={<AlertTriangle className="h-4 w-4 text-[var(--color-warning)]" />}
          badge={
            failedMeetings > 0 ? (
              <StatusBadge tone="error">{failedMeetings} Failed</StatusBadge>
            ) : (
              <StatusBadge tone="cyan">{processingMeetings} Active</StatusBadge>
            )
          }
          footerLeft="Celery + Redis"
          footerRight="Local Whisper + Ollama"
        />
      </div>

      {/* Main 2-Column Dashboard Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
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
                    Upload MP3, WAV, or M4A recordings for transcription and summarization
                  </p>
                </div>
              </div>
              <span className="tn-font-mono text-[11px] text-[var(--text-muted)] shrink-0">
                Max 100MB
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
                accept=".mp3,.wav,.m4a,audio/*"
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
                      Supports: MP3, WAV, M4A
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="tn-btn-secondary text-xs py-1.5 mt-1"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Browse Files</span>
                </button>
              </div>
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
                  {totalMeetings} recorded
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

            {loading ? (
              <GlassCard className="p-8 text-center text-xs text-[var(--text-muted)]">
                Loading meetings from PostgreSQL...
              </GlassCard>
            ) : displayedMeetings.length === 0 ? (
              <GlassCard className="p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-[var(--text-primary)]">No meetings recorded yet</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Upload an MP3, WAV, or M4A recording to start your first AI meeting workspace.
                </p>
                <Link to="/upload" className="tn-btn-primary text-xs inline-flex">
                  Upload First Recording
                </Link>
              </GlassCard>
            ) : (
              <div className="space-y-4">
                {displayedMeetings.map((meeting, idx) => (
                  <MeetingCard key={meeting.id} meeting={meeting} expanded={idx === 0} />
                ))}
              </div>
            )}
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
              <StatusBadge tone={pendingCount > 0 ? 'warning' : 'green'}>
                {pendingCount} Pending
              </StatusBadge>
            </div>

            {pendingActions.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-3">
                No pending action items across your meetings.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pendingActions.slice(0, 6).map((item) => (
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
            )}
          </GlassCard>

          {/* Pipeline Overview Donut */}
          <GlassCard className="p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Pipeline Overview</h2>
              <span className="text-[11px] font-medium text-[var(--color-green)]">
                • Local AI Engine
              </span>
            </div>

            <div className="flex items-center gap-4">
              <div className="relative h-28 w-28 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={ringData}
                      dataKey="value"
                      innerRadius={36}
                      outerRadius={48}
                      startAngle={90}
                      endAngle={-270}
                      stroke="none"
                    >
                      {ringData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-lg font-bold text-[var(--text-primary)] leading-none">
                    {totalMeetings}
                  </span>
                  <span className="text-[9px] uppercase tracking-wider text-[var(--text-muted)] mt-0.5">
                    Meetings
                  </span>
                </div>
              </div>

              <div className="flex-1 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--color-green)]" />
                    {completedMeetings} Completed
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--color-purple)]" />
                    {processingMeetings} Processing
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--color-error)]" />
                    {failedMeetings} Failed
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
              <span>Groq Whisper + Gemini RAG</span>
              <Link to="/assistant" className="text-[var(--color-purple)] hover:underline inline-flex items-center gap-1">
                <Sparkles className="h-3 w-3" />
                Ask AI
              </Link>
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  )
}
