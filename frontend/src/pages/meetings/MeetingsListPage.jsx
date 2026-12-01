import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, Sparkles, Upload } from 'lucide-react'
import { GlassCard } from '../../components/common/GlassCard'
import { MeetingCard } from '../../components/meetings/MeetingCard'
import { useMeetings } from '../../hooks/useAppState'

export function MeetingsListPage() {
  const { meetings } = useMeetings()
  const [query, setQuery] = useState('')
  const [selectedTag, setSelectedTag] = useState('all')

  const allTags = ['all', ...Array.from(new Set(meetings.flatMap((m) => m.tags || [])))]

  const filtered = meetings.filter((m) => {
    const matchesTag = selectedTag === 'all' || (m.tags || []).includes(selectedTag)
    const q = query.trim().toLowerCase()
    const matchesQuery =
      !q ||
      m.title.toLowerCase().includes(q) ||
      m.executiveSummary.toLowerCase().includes(q)
    return matchesTag && matchesQuery
  })

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">All Meetings</h1>
          <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)]">
            Browse diarized recordings, executive syntheses, verified decisions, and assigned tasks.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link to="/assistant" className="tn-btn-secondary text-xs">
            <Sparkles className="h-3.5 w-3.5 text-[var(--color-purple)]" />
            <span>Query All Meetings</span>
          </Link>
          <Link to="/upload" className="tn-btn-primary text-xs">
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Recording</span>
          </Link>
        </div>
      </div>

      {/* Filter Bar */}
      <GlassCard className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter meetings by title or summary..."
            aria-label="Filter meetings"
            className="tn-input pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {allTags.slice(0, 8).map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag(tag)}
              className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                selectedTag === tag
                  ? 'border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--text-primary)] font-medium'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tag === 'all' ? 'All Tags' : tag}
            </button>
          ))}
        </div>
      </GlassCard>

      {/* Meetings List */}
      {filtered.length === 0 ? (
        <GlassCard className="p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--text-primary)]">No meetings match your filters</p>
          <p className="text-xs text-[var(--text-muted)]">Try clearing your tag filter or search query.</p>
        </GlassCard>
      ) : (
        <div className="space-y-4">
          {filtered.map((m, idx) => (
            <MeetingCard key={m.id} meeting={m} expanded={idx === 0} />
          ))}
        </div>
      )}
    </div>
  )
}
