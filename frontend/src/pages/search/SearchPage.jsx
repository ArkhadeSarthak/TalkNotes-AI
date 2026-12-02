import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ExternalLink, Play, Search, X } from 'lucide-react'
import { CopyButton } from '../../components/common/CopyButton'
import { GlassCard } from '../../components/common/GlassCard'
import { StatusBadge } from '../../components/common/StatusBadge'
import { searchService } from '../../services/searchService'

const CATEGORIES = [
  { id: 'all', label: 'All Results' },
  { id: 'transcripts', label: 'Transcripts' },
  { id: 'titles', label: 'Meetings' },
]

export function SearchPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const [query, setQuery] = useState(searchParams.get('q') || '')
  const [category, setCategory] = useState('all')
  const [language, setLanguage] = useState('all')
  const [results, setResults] = useState([])
  const [totalMatches, setTotalMatches] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState(null)

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(() => {
        if (!active) return null
        setLoading(true)
        setError('')
        return searchService.search({ query, category, language })
      })
      .then((res) => {
        if (!active || !res) return
        setResults(res.results)
        setTotalMatches(res.totalMatches)
        if (res.results.length > 0) setSelectedId(res.results[0].id)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Search failed.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [query, category, language])

  const selectedItem = results.find((r) => r.id === selectedId) || results[0] || null

  return (
    <div className="space-y-5">
      <search>
        <div className="relative flex items-center rounded-2xl border border-[var(--color-purple-border)] bg-[var(--bg-card)] px-4 py-2.5">
          <Search className="h-5 w-5 text-[var(--color-purple)] shrink-0 mr-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search meeting titles, summaries, and transcript keywords..."
            aria-label="Global semantic search"
            className="w-full bg-transparent text-base font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-2 py-1 text-[11px] text-[var(--text-secondary)]"
            >
              <X className="h-3 w-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </search>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                category === cat.id
                  ? 'border-transparent bg-[var(--color-purple)] text-white'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          aria-label="Language filter"
          className="tn-input w-auto text-xs"
        >
          <option value="all">All Languages</option>
          <option value="en">English (en)</option>
          <option value="hi">Hindi (hi)</option>
          <option value="mr">Marathi (mr)</option>
        </select>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] p-3 text-xs text-[var(--color-error)]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7 space-y-3">
          <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
            {loading ? 'Searching...' : `${totalMatches} matched results`}
          </div>

          {!loading && results.length === 0 ? (
            <GlassCard className="p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-[var(--text-primary)]">No matches found</p>
              <p className="text-xs text-[var(--text-muted)]">
                Try another keyword or upload a meeting recording first.
              </p>
            </GlassCard>
          ) : (
            results.map((item) => (
              <GlassCard
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                className={`p-4 space-y-2.5 cursor-pointer ${
                  selectedItem?.id === item.id
                    ? 'border-[var(--color-purple-border)] ring-1 ring-[var(--color-purple-muted)]'
                    : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <StatusBadge tone={item.categoryKey === 'transcripts' ? 'cyan' : 'purple'}>
                      {item.category}
                    </StatusBadge>
                    <span className="truncate text-xs font-medium text-[var(--text-secondary)]">
                      {item.meetingTitle}
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">{item.date}</span>
                </div>

                <p className="text-xs sm:text-sm text-[var(--text-primary)]">{item.excerpt}</p>

                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>
                    {item.speaker} • <span className="tn-font-mono">{item.timestamp}</span>
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      navigate(
                        item.ctaType === 'audio'
                          ? `/meetings/${item.meetingId}?tab=transcript&t=${item.seconds}`
                          : `/meetings/${item.meetingId}`
                      )
                    }}
                    className="tn-btn-secondary text-xs py-1 px-2.5"
                  >
                    {item.ctaType === 'audio' ? (
                      <Play className="h-3 w-3" />
                    ) : (
                      <ExternalLink className="h-3 w-3" />
                    )}
                    <span>{item.ctaLabel}</span>
                  </button>
                </div>
              </GlassCard>
            ))
          )}
        </div>

        <GlassCard className="xl:col-span-5 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Result Preview</h2>
          {!selectedItem ? (
            <p className="text-xs text-[var(--text-muted)]">
              Select a search hit to inspect its transcript excerpt and copy citation.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                {selectedItem.meetingTitle}
              </div>
              <div className="rounded-xl border border-[var(--color-purple-border)] bg-[var(--bg-card-secondary)] p-3 text-xs text-[var(--text-primary)]">
                <div className="font-semibold text-[var(--color-purple)] mb-1">
                  [{selectedItem.timestamp}] {selectedItem.speaker}
                </div>
                <p>{selectedItem.excerpt}</p>
              </div>
              <CopyButton
                text={`> ${selectedItem.excerpt}\n— ${selectedItem.speaker} (${selectedItem.timestamp})`}
                label="Copy Excerpt with Timestamp"
                className="w-full justify-center"
              />
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  )
}
