import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  ExternalLink,
  History,
  Play,
  Pause,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { AudioWaveform } from '../../components/audio/AudioWaveform'
import { CopyButton } from '../../components/common/CopyButton'
import { GlassCard } from '../../components/common/GlassCard'
import { SpeakerAvatar } from '../../components/common/SpeakerAvatar'
import { StatusBadge } from '../../components/common/StatusBadge'
import { useToast } from '../../hooks/useAppState'
import { HOT_TOPICS } from '../../services/mockData'
import { searchService } from '../../services/searchService'

const CATEGORIES = [
  { id: 'all', label: 'All Results', count: 18 },
  { id: 'transcripts', label: 'Transcripts', count: 9 },
  { id: 'actions', label: 'Action Items', count: 4 },
  { id: 'decisions', label: 'Decisions', count: 3 },
  { id: 'titles', label: 'Meeting Titles', count: 2 },
]

function highlightExcerpt(text, term) {
  if (!term) return text
  const idx = text.toLowerCase().indexOf(term.toLowerCase())
  if (idx === -1) return text
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-[var(--color-purple)] px-1 py-0.5 text-white font-medium">
        {text.slice(idx, idx + term.length)}
      </mark>
      {text.slice(idx + term.length)}
    </>
  )
}

export function SearchPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { addToast } = useToast()

  const [query, setQuery] = useState(searchParams.get('q') || 'budget')
  const [category, setCategory] = useState('all')
  const [dateRange, setDateRange] = useState('30d')
  const [speaker, setSpeaker] = useState('all')
  const [results, setResults] = useState([])
  const [meta, setMeta] = useState({ latencyMs: 14, totalMatches: 18 })
  const [selectedId, setSelectedId] = useState('sr-1')
  const [syncPlaying, setSyncPlaying] = useState(false)
  const [recentTopics, setRecentTopics] = useState(HOT_TOPICS)

  useEffect(() => {
    let active = true
    searchService.search({ query, category, speaker, dateRange }).then((res) => {
      if (!active) return
      setResults(res.results)
      setMeta({ latencyMs: res.latencyMs, totalMatches: res.totalMatches })
      if (res.results.length > 0 && !res.results.some((r) => r.id === selectedId)) {
        setSelectedId(res.results[0].id)
      }
    })
    return () => {
      active = false
    }
  }, [query, category, speaker, dateRange, selectedId])

  const selectedItem = results.find((r) => r.id === selectedId) || results[0]

  const handleAction = (item) => {
    if (item.ctaType === 'task') {
      navigate(`/meetings/${item.meetingId}?tab=actions`)
    } else if (item.ctaType === 'audio') {
      navigate(`/meetings/${item.meetingId}?t=${item.seconds}`)
    } else {
      navigate(`/meetings/${item.meetingId}`)
    }
  }

  return (
    <div className="space-y-5">
      {/* Top Semantic Search Input */}
      <search>
        <div className="relative flex items-center rounded-2xl border border-[var(--color-purple-border)] bg-[var(--bg-card)] px-4 py-2.5 shadow-[0_0_24px_rgba(145,119,255,0.12)]">
          <Search className="h-5 w-5 text-[var(--color-purple)] shrink-0 mr-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search transcripts, decisions, action items, or use speaker:David..."
            aria-label="Global semantic search"
            className="w-full bg-transparent text-base font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <div className="flex items-center gap-2 shrink-0">
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3 w-3" />
                <span>Esc</span>
              </button>
            )}
            <kbd className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-2 py-1 tn-font-mono text-[11px] text-[var(--text-muted)]">
              ⌘K
            </kbd>
          </div>
        </div>
      </search>

      {/* Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => {
            const active = category === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-transparent bg-[var(--color-purple)] text-white'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{cat.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-[var(--bg-card-secondary)] text-[var(--text-muted)]'
                  }`}
                >
                  {cat.count}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs">
            <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              aria-label="Date range filter"
              className="bg-transparent text-xs text-[var(--text-primary)] focus:outline-none"
            >
              <option value="30d">Past 30 Days</option>
              <option value="7d">Past 7 Days</option>
              <option value="all">All Time</option>
            </select>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs">
            <Users className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <select
              value={speaker}
              onChange={(e) => setSpeaker(e.target.value)}
              aria-label="Speaker filter"
              className="bg-transparent text-xs text-[var(--text-primary)] focus:outline-none"
            >
              <option value="all">All 12 Speakers</option>
              <option value="David">David S.</option>
              <option value="Sarah">Sarah L.</option>
              <option value="Marcus">Marcus Chen</option>
              <option value="Alex">Alex M.</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setResults((r) => [...r].reverse())}
            title="Toggle relevance sort"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main 2-Column Results + Source Synchronizer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Results Column */}
        <div className="xl:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
            <span className="font-semibold uppercase tracking-wider">
              Matched Hits • Ranked by Semantic Relevance
            </span>
            <span className="tn-font-mono text-[var(--color-green)]">
              Query Latency: {meta.latencyMs}ms (Vector Hybrid)
            </span>
          </div>

          {results.length === 0 ? (
            <GlassCard className="p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                No semantic matches found for &ldquo;{query}&rdquo;
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Try searching &ldquo;budget&rdquo;, &ldquo;SOC2&rdquo;, or &ldquo;Whisper&rdquo;.
              </p>
            </GlassCard>
          ) : (
            <div className="space-y-3">
              {results.map((item) => {
                const isSelected = selectedItem?.id === item.id
                return (
                  <GlassCard
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`p-4 space-y-3 cursor-pointer transition-all ${
                      isSelected
                        ? 'border-[var(--color-purple-border)] ring-1 ring-[var(--color-purple-muted)]'
                        : 'hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <StatusBadge
                          tone={
                            item.categoryKey === 'decisions'
                              ? 'purple'
                              : item.categoryKey === 'actions'
                              ? 'green'
                              : item.categoryKey === 'transcripts'
                              ? 'cyan'
                              : 'neutral'
                          }
                        >
                          {item.category}
                        </StatusBadge>
                        <span className="truncate text-xs font-medium text-[var(--text-secondary)]">
                          {item.meetingTitle}
                        </span>
                      </div>
                      <span className="text-[11px] text-[var(--text-muted)]">{item.date}</span>
                    </div>

                    {item.categoryKey === 'titles' ? (
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-[var(--text-primary)]">
                            {highlightExcerpt(item.meetingTitle, query || item.highlightTerm)}
                          </div>
                          <div className="mt-1 text-xs text-[var(--color-green)]">
                            • {item.scheduledMeta}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleAction(item)
                          }}
                          aria-label="Open meeting"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-primary)]"
                        >
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-primary)]">
                          {highlightExcerpt(item.excerpt, query || item.highlightTerm)}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                              <SpeakerAvatar
                                initials={item.speaker
                                  .split(' ')
                                  .map((p) => p[0])
                                  .join('')
                                  .slice(0, 2)}
                                name={item.speaker}
                                color="#77C8FF"
                                size="xs"
                              />
                              {item.speaker}
                            </span>
                            {item.dueText ? (
                              <span>{item.dueText}</span>
                            ) : (
                              <>
                                <span className="tn-font-mono">{item.timestamp}</span>
                                <span className="text-[var(--color-green)]">
                                  • {item.matchConfidence}
                                </span>
                              </>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleAction(item)
                            }}
                            className={
                              item.ctaType === 'workspace'
                                ? 'tn-btn-primary text-xs py-1 px-2.5'
                                : 'tn-btn-secondary text-xs py-1 px-2.5'
                            }
                          >
                            {item.ctaType === 'audio' && <Play className="h-3 w-3 fill-current" />}
                            {item.ctaType === 'task' && <CheckCircle2 className="h-3 w-3" />}
                            {item.ctaType === 'workspace' && <ExternalLink className="h-3 w-3" />}
                            <span>{item.ctaLabel}</span>
                          </button>
                        </div>
                      </>
                    )}
                  </GlassCard>
                )
              })}
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] pt-1">
            <span>
              Showing {results.length} of {meta.totalMatches} semantic matches across meetings
            </span>
            <button
              type="button"
              onClick={() =>
                addToast({
                  title: 'Semantic index loaded',
                  description: 'All matched records in current demo corpus displayed.',
                  tone: 'info',
                })
              }
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Load remaining matches ⌄
            </button>
          </div>
        </div>

        {/* Right Column: Instant Source Synchronizer */}
        <GlassCard className="xl:col-span-5 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-cyan)]">
              <Sparkles className="h-3.5 w-3.5" />
              Instant Source Synchronizer
            </span>
            <StatusBadge tone="green" dot>
              Audio Engine Locked
            </StatusBadge>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-4 space-y-3">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span className="uppercase tracking-wider font-semibold">Source Session Track</span>
              <span>Stereo 48kHz Diarized</span>
            </div>

            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {selectedItem?.meetingTitle || 'Q3 Product Roadmap & AI Agent Strategy'}
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                Recorded {selectedItem?.date || 'Oct 15, 2024'} • Duration: 52m 14s • 4 Speakers
                Identified
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setSyncPlaying((p) => !p)}
                  aria-label={syncPlaying ? 'Pause source synchronizer' : 'Play source synchronizer'}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-purple)] text-white"
                >
                  {syncPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current ml-0.5" />
                  )}
                </button>
                <div>
                  <div className="tn-font-mono text-xs font-bold text-[var(--text-primary)]">
                    {selectedItem?.timestamp || '39:50'}.4
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">Target Anchor</div>
                </div>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5">
                  Window: -30s / +30s
                </span>
                <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5">
                  1.25x
                </span>
              </div>
            </div>

            <AudioWaveform progress={0.62} isPlaying={syncPlaying} height={46} barCount={34} />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Synchronized Transcript Feed
              </span>
              <span className="text-[var(--color-green)]">🔒 Lockstep Enabled</span>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {(selectedItem?.syncFeed?.length
                ? selectedItem.syncFeed
                : [
                    {
                      speaker: selectedItem?.speakerFull || 'David Stern',
                      role: selectedItem?.speakerRole || 'VP Eng',
                      time: selectedItem?.timestamp || '39:50',
                      active: true,
                      text: selectedItem?.excerpt || '',
                    },
                  ]
              ).map((entry, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl border p-3 text-xs leading-relaxed ${
                    entry.active
                      ? 'border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-muted)]'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold text-[var(--text-primary)]">{entry.speaker}</span>
                    {entry.role && (
                      <span className="rounded bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] text-[var(--color-purple)]">
                        {entry.role}
                      </span>
                    )}
                    <span className="tn-font-mono text-[10px] text-[var(--text-muted)]">
                      {entry.time}
                    </span>
                  </div>
                  <p>{entry.text}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <CopyButton
              text={`> ${selectedItem?.excerpt || ''}\n— ${selectedItem?.speakerFull || 'Speaker'} (${
                selectedItem?.timestamp || '39:50'
              })`}
              label="Copy Excerpt with Timestamp & Speaker Attribution"
              className="w-full justify-center py-2"
            />
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span>Format: Markdown formatted blockquote</span>
              <button
                type="button"
                onClick={() =>
                  addToast({
                    title: 'Notion bridge queued',
                    description: 'Formatted blockquote staged for workspace export.',
                    tone: 'info',
                  })
                }
                className="text-[var(--color-purple)] hover:underline"
              >
                Send to Notion ↗
              </button>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Bottom Recent Queries & Hot Topics */}
      <GlassCard className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <History className="h-4 w-4 text-[var(--color-purple)]" />
            Recent Queries &amp; Hot Topics
          </span>
          <button
            type="button"
            onClick={() => setRecentTopics([])}
            className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            Clear Search History
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {recentTopics.map((topic) => (
            <button
              key={topic.label}
              type="button"
              onClick={() => setQuery(topic.query)}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:border-[var(--color-purple-border)]"
            >
              <span>{topic.label}</span>
              <span className="text-[11px] text-[var(--text-muted)]">{topic.count}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
          <span>
            <strong className="rounded bg-[var(--color-purple-muted)] px-1.5 py-0.5 text-[var(--color-purple)] mr-1.5">
              PROTIP
            </strong>
            Filter by speaker using <code className="text-[var(--color-cyan)]">speaker:David</code> or
            date using <code className="text-[var(--color-cyan)]">before:yesterday</code>
          </span>
          <span className="hidden sm:inline tn-font-mono">
            ↑ ↓ to navigate results &nbsp; ↵ to select
          </span>
        </div>
      </GlassCard>
    </div>
  )
}
