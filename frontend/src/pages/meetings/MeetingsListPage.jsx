import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, Sparkles, Trash2, Upload } from 'lucide-react'
import { GlassCard } from '../../components/common/GlassCard'
import { MeetingCard } from '../../components/meetings/MeetingCard'
import { useMeetings, useToast } from '../../hooks/useAppState'
import { meetingsService } from '../../services/meetingsService'

export function MeetingsListPage() {
  const { refreshMeetings } = useMeetings()
  const { addToast } = useToast()
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadList = async (p = page, q = query, st = statusFilter) => {
    setLoading(true)
    setError('')
    try {
      const res = await meetingsService.listMeetings({
        page: p,
        page_size: 10,
        search: q || undefined,
        status: st === 'all' ? undefined : st,
      })
      setItems(res.items)
      setTotal(res.total)
    } catch (err) {
      setError(err.message || 'Unable to load meetings.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) loadList(page, query, statusFilter)
    })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, statusFilter])

  const handleDelete = async (id, title) => {
    try {
      await meetingsService.deleteMeeting(id)
      addToast({ title: 'Meeting deleted', description: `${title} removed.`, tone: 'info' })
      await refreshMeetings()
      await loadList(page, query, statusFilter)
    } catch (err) {
      addToast({ title: 'Delete failed', description: err.message, tone: 'error' })
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">All Meetings</h1>
          <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)]">
            {total} meetings stored in PostgreSQL with full transcript &amp; vector lifecycle management.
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

      <GlassCard className="p-4 flex flex-wrap items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setPage(1)
            loadList(1, query, statusFilter)
          }}
          className="relative flex-1 min-w-[220px] flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search meetings by title..."
              aria-label="Search meetings"
              className="tn-input pl-9"
            />
          </div>
          <button type="submit" className="tn-btn-secondary text-xs">
            Search
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          {['all', 'completed', 'processing', 'queued', 'failed'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setPage(1)
                setStatusFilter(st)
              }}
              className={`rounded-lg border px-2.5 py-1 text-xs capitalize transition-colors ${
                statusFilter === st
                  ? 'border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--text-primary)] font-medium'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </GlassCard>

      {error && (
        <div role="alert" className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] p-3 text-xs text-[var(--color-error)]">
          {error}
        </div>
      )}

      {loading ? (
        <GlassCard className="p-10 text-center text-xs text-[var(--text-muted)]">
          Loading meetings...
        </GlassCard>
      ) : items.length === 0 ? (
        <GlassCard className="p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-[var(--text-primary)]">No meetings found</p>
          <p className="text-xs text-[var(--text-muted)]">
            Upload a recording or adjust your status/search filters.
          </p>
        </GlassCard>
      ) : (
        <div className="space-y-4">
          {items.map((m, idx) => (
            <div key={m.id} className="relative group">
              <MeetingCard meeting={m} expanded={idx === 0} />
              <button
                type="button"
                onClick={() => handleDelete(m.id, m.title)}
                title="Delete meeting"
                aria-label={`Delete ${m.title}`}
                className="mt-2 inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--color-error)]"
              >
                <Trash2 className="h-3 w-3" />
                <span>Delete Meeting</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {total > 10 && (
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="tn-btn-secondary text-xs"
          >
            Previous
          </button>
          <span>
            Page {page} of {Math.ceil(total / 10)}
          </span>
          <button
            type="button"
            disabled={page >= Math.ceil(total / 10)}
            onClick={() => setPage((p) => p + 1)}
            className="tn-btn-secondary text-xs"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}
