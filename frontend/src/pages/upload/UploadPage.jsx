import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AudioLines, CheckCircle2, FolderUp, Globe, RefreshCw, Shield, Sparkles, UploadCloud, X } from 'lucide-react'
import { GlassCard } from '../../components/common/GlassCard'
import { SelectField } from '../../components/common/SelectField'
import { StatusBadge } from '../../components/common/StatusBadge'
import { ProcessingPipeline } from '../../components/upload/ProcessingPipeline'
import { useMeetings, useToast } from '../../hooks/useAppState'
import { meetingsService } from '../../services/meetingsService'

const STAGE_ORDER = [
  { key: 'queued', title: '1. Audio validation & metadata', detail: 'File validated, stored, and audio metadata extracted' },
  {
    key: 'transcribing',
    aliases: ['preparing_audio', 'transcribing_groq'],
    title: '2. Groq Whisper Large V3 Turbo STT',
    detail: 'Extracting timestamped segments directly from audio (chunked if >24 MiB)',
  },
  { key: 'summarizing', title: '3. Generating 5-line summary', detail: 'Gemini LLM executive synthesis' },
  { key: 'extracting_actions', title: '4. Extracting action items', detail: 'Identifying tasks, owners, and due dates' },
  { key: 'extracting_decisions', title: '5. Extracting verified decisions', detail: 'Linking decisions to transcript segment IDs' },
  { key: 'indexing_embeddings', title: '6. Indexing vector embeddings', detail: 'Generating SentenceTransformer embeddings for RAG search' },
]

function buildStagesFromJob(job, uploadProgress) {
  if (!job) {
    return STAGE_ORDER.map((s, idx) => ({
      id: idx + 1,
      title: s.title,
      detail: s.detail,
      queuedDetail: s.detail,
      status: idx === 0 && uploadProgress > 0 ? 'processing' : 'pending',
      progress: idx === 0 ? uploadProgress : 0,
    }))
  }

  if (job.status === 'completed') {
    return STAGE_ORDER.map((s, idx) => ({
      id: idx + 1,
      title: s.title,
      detail: s.detail,
      queuedDetail: s.detail,
      status: 'completed',
      progress: 100,
    }))
  }

  const activeIdx = Math.max(
    0,
    STAGE_ORDER.findIndex(
      (s) => s.key === job.current_stage || (s.aliases && s.aliases.includes(job.current_stage))
    )
  )

  return STAGE_ORDER.map((s, idx) => {
    if (job.status === 'failed' && idx === activeIdx) {
      return {
        id: idx + 1,
        title: s.title,
        detail: job.error_message || 'Stage failed.',
        queuedDetail: s.detail,
        status: 'failed',
        progress: job.progress || 0,
      }
    }
    if (idx < activeIdx) {
      return { id: idx + 1, title: s.title, detail: s.detail, queuedDetail: s.detail, status: 'completed', progress: 100 }
    }
    if (idx === activeIdx) {
      return {
        id: idx + 1,
        title: s.title,
        detail: s.detail,
        queuedDetail: s.detail,
        status: job.status === 'queued' ? 'pending' : 'processing',
        progress: job.progress || 0,
      }
    }
    return { id: idx + 1, title: s.title, detail: s.detail, queuedDetail: s.detail, status: 'pending', progress: 0 }
  })
}

const MAX_UPLOAD_MB = 50
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024

export function UploadPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { refreshMeetings } = useMeetings()
  const { addToast } = useToast()
  const inputRef = useRef(null)

  const preloaded = location.state?.preloadedFile || null
  const [selectedFile, setSelectedFile] = useState(preloaded)
  const [title, setTitle] = useState(preloaded ? preloaded.name.replace(/\.[^.]+$/, '') : '')
  const [language, setLanguage] = useState('auto')
  const [tags] = useState('')
  const [dragOver, setDragOver] = useState(false)

  const [uploading, setUploading] = useState(false)
  const [uploadPct, setUploadPct] = useState(0)
  const [uploadError, setUploadError] = useState('')
  const [jobInfo, setJobInfo] = useState(null)
  const [meetingId, setMeetingId] = useState(null)

  const stages = buildStagesFromJob(jobInfo, uploadPct)
  const overallProgress = jobInfo ? jobInfo.progress : uploadPct

  useEffect(() => {
    if (!jobInfo?.id || jobInfo.status === 'completed' || jobInfo.status === 'failed') return

    const timer = setInterval(async () => {
      try {
        const updated = await meetingsService.getJobStatus(jobInfo.id)
        setJobInfo(updated)
        if (updated.status === 'completed') {
          await refreshMeetings()
          addToast({
            title: 'Meeting processing completed',
            description: 'Transcript, summary, actions, and RAG vectors are ready.',
            tone: 'success',
          })
        } else if (updated.status === 'failed') {
          addToast({
            title: 'Processing failed',
            description: updated.error_message || 'Check backend worker logs.',
            tone: 'error',
          })
        }
      } catch {
        // Keep polling on transient error
      }
    }, 2000)

    return () => clearInterval(timer)
  }, [jobInfo, refreshMeetings, addToast])

  const handleFilePick = (file) => {
    if (!file) return
    const ext = file.name.split('.').pop()?.toLowerCase()
    if (!['mp3', 'wav', 'm4a', 'ogg', 'flac', 'webm'].includes(ext || '')) {
      setUploadError('Unsupported audio format. Allowed formats: MP3, WAV, M4A, OGG, FLAC, WEBM.')
      return
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError(
        `File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the ${MAX_UPLOAD_MB} MB Supabase Storage upload limit.`
      )
      return
    }
    setUploadError('')
    setSelectedFile(file)
    setTitle(file.name.replace(/\.[^.]+$/, ''))
    setJobInfo(null)
    setMeetingId(null)
    setUploadPct(0)
  }

  const handleStartUpload = async (e) => {
    e.preventDefault()
    if (!selectedFile || uploading) return
    setUploading(true)
    setUploadError('')
    setUploadPct(0)

    try {
      const res = await meetingsService.uploadAudio(
        selectedFile,
        { title: title.trim() || selectedFile.name, language, tags },
        (pct) => setUploadPct(pct)
      )
      setMeetingId(res.meeting_id)
      const initialJob = await meetingsService.getJobStatus(res.job_id)
      setJobInfo(initialJob)
      await refreshMeetings()
      addToast({
        title: 'Audio uploaded',
        description: `Meeting queued (status: ${initialJob.status}).`,
        tone: 'success',
      })
    } catch (err) {
      setUploadError(err.message || 'Upload failed.')
      addToast({ title: 'Upload failed', description: err.message, tone: 'error' })
    } finally {
      setUploading(false)
    }
  }

  const handleRetry = async () => {
    if (!jobInfo?.id) return
    try {
      const retried = await meetingsService.retryJob(jobInfo.id)
      setJobInfo(retried)
      addToast({ title: 'Job re-queued', tone: 'info' })
    } catch (err) {
      addToast({ title: 'Retry failed', description: err.message, tone: 'error' })
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          {/* <div className="text-[11px] text-[var(--text-muted)] mb-1">
            Workspace &rsaquo; Meetings &rsaquo; Ingestion &amp; Audio Pipeline
          </div> */}
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            Upload Meeting Audio
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl">
            Upload MP3, WAV, M4A, OGG, FLAC, or WEBM recordings to private Supabase Cloud Storage for Groq Whisper transcription.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone="cyan">Groq Whisper Large V3 Turbo</StatusBadge>
          <StatusBadge tone="green">
            <Shield className="h-3 w-3" /> Private Supabase Storage
          </StatusBadge>
          <StatusBadge tone="neutral">Max File: 50 MB</StatusBadge>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".mp3,.wav,.m4a,.ogg,.flac,.webm,audio/*"
        className="sr-only"
        onChange={(e) => handleFilePick(e.target.files?.[0])}
      />

      {uploadError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-muted)] px-4 py-3 text-xs text-[var(--color-error)]"
        >
          {uploadError}
        </div>
      )}

      {!selectedFile ? (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragOver(false)
            handleFilePick(e.dataTransfer.files?.[0])
          }}
          className={`rounded-2xl border-2 border-dashed p-10 text-center transition-colors ${dragOver
            ? 'border-[var(--color-purple)] bg-[var(--color-purple-muted)]'
            : 'border-[var(--border-strong)] bg-[var(--bg-card)]'
            }`}
          onClick={() => inputRef.current?.click()}
        >
          <UploadCloud className="mx-auto h-10 w-10 text-[var(--color-purple)]" />
          <h2 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
            Drop meeting audio file here to start ingestion
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Supported formats: MP3, WAV, M4A • Maximum file size 100 MB
          </p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="tn-btn-primary mt-4 text-xs"
          >
            Select Audio File
          </button>
        </div>
      ) : (
        <GlassCard className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--color-purple)]">
                <AudioLines className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {selectedFile.name}
                  </span>
                  <StatusBadge tone="cyan">
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                  </StatusBadge>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={uploading}
                className="tn-btn-secondary text-xs py-1.5"
              >
                <FolderUp className="h-3.5 w-3.5" />
                <span>Replace File</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null)
                  setJobInfo(null)
                }}
                disabled={uploading}
                aria-label="Remove uploaded file"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)] hover:text-[var(--color-error)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {!jobInfo && (
            <form onSubmit={handleStartUpload} className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--border-subtle)]">
              <div className="sm:col-span-2">
                <label htmlFor="up-title" className="block text-[11px] text-[var(--text-muted)] mb-1">
                  Meeting Title
                </label>
                <input
                  id="up-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Marketing Q3 Budget Review"
                  className="tn-input text-xs"
                  required
                />
              </div>
              <div>
                <label htmlFor="up-lang" className="block text-[11px] text-[var(--text-muted)] mb-1">
                  Language
                </label>
                <SelectField
                  icon={Globe}
                  wrapperClassName="w-full"
                  id="up-lang"
                  name="language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                >
                  <option value="auto">Auto Detect</option>
                  <option value="en">English (en)</option>
                  <option value="hi">Hindi (hi)</option>
                  <option value="mr">Marathi (mr)</option>
                </SelectField>
              </div>
              <div className="flex items-end">
                <button type="submit" disabled={uploading} className="tn-btn-primary w-full text-xs py-2.5">
                  {uploading ? `Uploading ${uploadPct}%...` : 'Upload & Process'}
                </button>
              </div>
            </form>
          )}
        </GlassCard>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7">
          <ProcessingPipeline
            stages={stages}
            overallProgress={overallProgress}
            estimatedRemaining={jobInfo ? `Status: ${jobInfo.status}` : 'Ready to upload'}
            onFastForward={() => { }}
            onRetryFailed={handleRetry}
            onOpenWorkspace={() => meetingId && navigate(`/meetings/${meetingId}`)}
          />
        </div>

        <div className="xl:col-span-5 space-y-4">
          <GlassCard className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Sparkles className="h-4 w-4 text-[var(--color-purple)]" />
                Job Status &amp; Telemetry
              </span>
              {jobInfo && (
                <button
                  type="button"
                  onClick={async () => {
                    const fresh = await meetingsService.getJobStatus(jobInfo.id)
                    setJobInfo(fresh)
                  }}
                  className="tn-btn-secondary text-[11px] py-1 px-2"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Refresh</span>
                </button>
              )}
            </div>

            {!jobInfo ? (
              <p className="text-xs text-[var(--text-muted)]">
                Select an audio file and click &ldquo;Upload &amp; Process&rdquo; to enqueue the
                Celery worker pipeline.
              </p>
            ) : (
              <div className="space-y-2 tn-font-mono text-xs text-[var(--text-secondary)]">
                <div>Job ID: {jobInfo.id}</div>
                <div>Meeting ID: {jobInfo.meeting_id}</div>
                <div>Stage: {jobInfo.current_stage}</div>
                <div>Status: {jobInfo.status} ({jobInfo.progress}%)</div>
                {jobInfo.error_message && (
                  <div className="text-[var(--color-error)] pt-1">Error: {jobInfo.error_message}</div>
                )}
                {jobInfo.status === 'completed' && meetingId && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/meetings/${meetingId}`)}
                      className="tn-btn-primary text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Open Meeting Workspace →</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </GlassCard>
        </div>
      </div>
    </div>
  )
}
