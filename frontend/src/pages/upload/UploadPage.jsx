import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AudioLines, CheckCircle2, FolderUp, Shield, Sparkles, UploadCloud, X } from 'lucide-react'
import { GlassCard } from '../../components/common/GlassCard'
import { StatusBadge } from '../../components/common/StatusBadge'
import { ProcessingPipeline } from '../../components/upload/ProcessingPipeline'
import { useMeetings, useToast } from '../../hooks/useAppState'
import { UPLOAD_PIPELINE_STAGES_TEMPLATE } from '../../services/mockData'

const WAVEFORM_SNAPSHOT = [28, 42, 74, 38, 66, 92, 50, 76, 84, 46, 88, 62, 70, 52, 90, 44, 60, 72]

const TELEMETRY_LOGS = [
  { ts: '10:41:58', level: '[INFO]', color: 'text-[var(--color-green)]', text: 'Dual-channel payload demuxed. 54.3m audio frames mapped.' },
  { ts: '10:42:00', level: '[VAD]', color: 'text-[var(--text-primary)]', text: 'Spectral speech boundaries confirmed. 4 isolated speakers tagged.' },
  { ts: '10:42:01', level: '[DIAR]', color: 'text-[var(--text-secondary)]', text: 'Chunk 22/36 diarized: Speaker 01 (Alex M.) - 99.4% confidence' },
  { ts: '10:42:03', level: '[DIAR]', color: 'text-[var(--text-secondary)]', text: 'Chunk 23/36 diarized: Speaker 02 (Elena R.) - 98.7% confidence' },
  { ts: '10:42:04', level: '[SYNC]', color: 'text-[var(--color-cyan)]', text: 'Acoustic inflection mapped. Sub-1.2s inference active.' },
  { ts: '10:42:06', level: '[NLP]', color: 'text-[var(--color-purple)]', text: 'Synthesizing timestamps for topic segments...' },
]

export function UploadPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { addUploadedMeeting } = useMeetings()
  const { addToast } = useToast()
  const inputRef = useRef(null)

  const preloaded = location.state?.preloadedFile

  const [activeFile, setActiveFile] = useState(() =>
    preloaded
      ? {
          name: preloaded.name,
          sizeLabel: `${(preloaded.size / (1024 * 1024)).toFixed(1)} MB`,
          duration: '28m 40s',
          sampleRate: '48kHz Dual-Stem 24-bit',
          uploadTime: '2.1s',
          url: URL.createObjectURL(preloaded),
        }
      : {
          name: 'Q3_Strategic_Executive_Sync_2025_Master.wav',
          sizeLabel: '142.8 MB',
          duration: '54m 18s',
          sampleRate: '48kHz Dual-Stem 24-bit',
          uploadTime: '4.2s',
          url: null,
        }
  )

  const [stages, setStages] = useState(UPLOAD_PIPELINE_STAGES_TEMPLATE)
  const [noiseWarning, setNoiseWarning] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [chunk, setChunk] = useState(24)

  const overallProgress = Math.round(
    stages.reduce((sum, st) => sum + st.progress, 0) / stages.length
  )
  const isCompleted = stages.every((s) => s.status === 'completed')

  useEffect(() => {
    if (!activeFile || isCompleted || stages.some((s) => s.status === 'failed')) return
    const timer = setInterval(() => {
      setChunk((c) => (c < 36 ? c + 1 : 36))
      setStages((prev) => {
        const idx = prev.findIndex((s) => s.status === 'processing')
        if (idx === -1) return prev
        const current = prev[idx]
        if (current.progress < 100) {
          const nextProg = Math.min(100, current.progress + 8)
          return prev.map((s, i) =>
            i === idx
              ? {
                  ...s,
                  progress: nextProg,
                  status: nextProg === 100 ? 'completed' : 'processing',
                }
              : i === idx + 1 && nextProg === 100
              ? { ...s, status: 'processing', progress: 15 }
              : s
          )
        }
        return prev
      })
    }, 1800)
    return () => clearInterval(timer)
  }, [activeFile, isCompleted, stages])

  const handleFilePick = (file) => {
    if (!file) return
    const allowed = ['mp3', 'wav', 'm4a', 'flac']
    const ext = file.name.split('.').pop()?.toLowerCase()
    if (ext && !allowed.includes(ext) && !file.type.startsWith('audio/')) {
      addToast({
        title: 'Unsupported file format',
        description: 'Please upload MP3, WAV, M4A, or FLAC audio.',
        tone: 'error',
      })
      return
    }
    setActiveFile({
      name: file.name,
      sizeLabel: `${Math.max(0.1, file.size / (1024 * 1024)).toFixed(1)} MB`,
      duration: '18m 12s',
      sampleRate: '48kHz Dual-Stem 24-bit',
      uploadTime: '1.8s',
      url: URL.createObjectURL(file),
    })
    setStages(
      UPLOAD_PIPELINE_STAGES_TEMPLATE.map((s, idx) =>
        idx === 0
          ? { ...s, status: 'completed', progress: 100 }
          : idx === 1
          ? { ...s, status: 'processing', progress: 35 }
          : { ...s, status: 'pending', progress: 0 }
      )
    )
    setChunk(8)
    setNoiseWarning(false)
    addToast({ title: 'Audio uploaded', description: `${file.name} ingestion started.`, tone: 'success' })
  }

  const fastForwardAll = () => {
    setStages((prev) => prev.map((s) => ({ ...s, status: 'completed', progress: 100 })))
    setChunk(36)
    addToast({
      title: 'Pipeline Completed',
      description: 'Diarized transcript, 5-line synthesis, and action items ready.',
      tone: 'success',
    })
  }

  const simulateNoise = () => {
    setNoiseWarning(true)
    setStages((prev) =>
      prev.map((s) => (s.id === 3 ? { ...s, status: 'failed' } : s))
    )
    addToast({
      title: 'Acoustic Degradation Detected',
      description: 'Background SNR dropped below threshold. Retry with Denoise Filter.',
      tone: 'error',
    })
  }

  const retryFailed = () => {
    setNoiseWarning(false)
    setStages((prev) =>
      prev.map((s) => (s.status === 'failed' ? { ...s, status: 'processing', progress: 72 } : s))
    )
    addToast({ title: 'Retrying Whisper v3 Turbo stage', description: 'Acoustic denoise filter engaged.', tone: 'info' })
  }

  const handleOpenSynthesizedWorkspace = () => {
    if (activeFile && activeFile.name !== 'Q3_Strategic_Executive_Sync_2025_Master.wav') {
      const cleanTitle = activeFile.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')
      const newId = `rec_${Date.now().toString(36)}`
      addUploadedMeeting({
        id: newId,
        title: cleanTitle,
        categoryBadge: 'INGESTED AUDIO',
        status: 'Completed',
        accuracy: '99.2% transcription confidence',
        dateLabel: 'Just now • Local Upload',
        relativeDate: 'Just now',
        durationLabel: activeFile.duration,
        shortDuration: activeFile.duration.split(' ')[0],
        durationSeconds: 1092,
        audioUrl: activeFile.url,
        tags: ['#uploaded', '#whisper-v3'],
        speakers: [
          { id: 'alex', name: 'Alex Morgan', shortName: 'Alex M.', role: 'Host', initials: 'AM', color: '#9177FF', share: 45, duration: '08m 10s' },
          { id: 'elena', name: 'Elena R.', shortName: 'Elena R.', role: 'Guest', initials: 'ER', color: '#77C8FF', share: 35, duration: '06m 20s' },
          { id: 'david', name: 'David K.', shortName: 'David K.', role: 'Lead', initials: 'DK', color: '#45D6AD', share: 20, duration: '03m 42s' },
        ],
        executiveSummary: `Automated demonstration synthesis generated for ${cleanTitle} (${activeFile.sampleRate}).`,
        summaryPoints: [
          { code: '01 // AUDIO INGESTION', text: `Processed ${activeFile.sizeLabel} across ${activeFile.sampleRate}.` },
          { code: '02 // DIARIZATION', text: '3 speakers isolated with 99.2% acoustic match accuracy.' },
        ],
        dashboardBullets: [`Ingested ${activeFile.name} (${activeFile.sizeLabel}) via client pipeline preview.`],
        metrics: {
          speakerDominance: { value: '45.0%', detail: 'Alex M.', progress: 45 },
          actionConversion: { value: '2 Items', detail: '100% Assigned', sub: 'Demo synthesis' },
          consensusConfidence: { value: '95.0%', detail: 'Verified', sub: 'Zero-Retention' },
          pacingCadence: { value: '140 wpm', detail: 'Clear audio', sub: '48kHz' },
        },
        discussionPoints: [],
        transcript: [
          {
            id: 'tr-up-1',
            speakerId: 'alex',
            timestamp: '00:15',
            seconds: 15,
            confidence: 99.2,
            text: `Loaded local recording "${activeFile.name}" into TalkNotes AI workspace preview.`,
          },
        ],
        actionItems: [],
        decisions: [],
      })
      navigate(`/meetings/${newId}`)
      return
    }
    navigate('/meetings/rec_8f99d10')
  }

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-[11px] text-[var(--text-muted)] mb-1">
            Workspace &rsaquo; Meetings &rsaquo; Ingestion &amp; Audio Pipeline
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            Upload Meeting Audio
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl">
            Ingest raw multi-channel audio recordings, stem tracks, or voicemails into high-density
            diarized transcripts, timestamped intelligence, and verifiable action items.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone="cyan">Whisper v3 Turbo HD</StatusBadge>
          <StatusBadge tone="green">
            <Shield className="h-3 w-3" /> Zero-Retention Enclave
          </StatusBadge>
          <StatusBadge tone="neutral">Max File: 500 MB</StatusBadge>
        </div>
      </div>

      {/* Pipeline Stepper Strip */}
      <GlassCard secondary className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span className="h-2 w-2 rounded-full bg-[var(--text-muted)]" />
            1. Dropzone &amp; Preparation
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--color-purple)] font-medium">
            <span className="h-2 w-2 rounded-full bg-[var(--color-purple)]" />
            2. Live Ingestion &amp; Processing ({overallProgress}%)
          </span>
          <span
            className={`inline-flex items-center gap-1.5 ${
              isCompleted ? 'text-[var(--color-green)] font-semibold' : 'text-[var(--text-muted)]'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-[var(--color-green)]" />
            3. Synthesis Ready
          </span>
          <span
            className={`inline-flex items-center gap-1.5 ${
              noiseWarning ? 'text-[var(--color-error)] font-semibold' : 'text-[var(--text-muted)]'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-[var(--color-error)]" />
            4. Acoustic Degradation Warning
          </span>
        </div>
        <span className="text-[11px] text-[var(--color-green)]">
          • Acoustic cluster node-09 online
        </span>
      </GlassCard>

      {/* Active File Card or Dropzone */}
      <input
        ref={inputRef}
        type="file"
        accept=".mp3,.wav,.m4a,.flac,audio/*"
        className="sr-only"
        onChange={(e) => handleFilePick(e.target.files?.[0])}
      />

      {activeFile ? (
        <GlassCard className="p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--color-purple-border)] bg-[var(--color-purple-muted)] text-[var(--color-purple)]">
              <AudioLines className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {activeFile.name}
                </span>
                <StatusBadge tone="green">Ingestion Lock</StatusBadge>
              </div>
              <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                {activeFile.sizeLabel} • Duration: {activeFile.duration} • {activeFile.sampleRate} •{' '}
                <span className="text-[var(--color-green)]">
                  Upload Complete ({activeFile.uploadTime})
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="tn-btn-secondary text-xs py-1.5"
            >
              <FolderUp className="h-3.5 w-3.5" />
              <span>Replace File</span>
            </button>
            <button
              type="button"
              onClick={simulateNoise}
              className="tn-btn-secondary text-xs py-1.5"
            >
              Simulate Noise Degradation
            </button>
            <button
              type="button"
              onClick={() => setActiveFile(null)}
              aria-label="Remove uploaded file"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] text-[var(--text-secondary)] hover:text-[var(--color-error)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </GlassCard>
      ) : (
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
          className={`rounded-2xl border-2 border-dashed p-10 text-center transition-colors ${
            dragOver
              ? 'border-[var(--color-purple)] bg-[var(--color-purple-muted)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-card)]'
          }`}
        >
          <UploadCloud className="mx-auto h-10 w-10 text-[var(--color-purple)]" />
          <h2 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
            Drop meeting audio file here to start ingestion
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Supported formats: MP3, WAV, M4A, FLAC • Maximum file size 500 MB
          </p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="tn-btn-primary mt-4 text-xs"
          >
            Select Audio File
          </button>
        </div>
      )}

      {/* Main 2-Column Pipeline + Telemetry */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7">
          <ProcessingPipeline
            stages={stages}
            overallProgress={overallProgress}
            estimatedRemaining="Est. ~18s remaining"
            onFastForward={fastForwardAll}
            onRetryFailed={retryFailed}
            onOpenWorkspace={handleOpenSynthesizedWorkspace}
          />
        </div>

        <div className="xl:col-span-5 space-y-5">
          {/* Real-Time Waveform Ingestion */}
          <GlassCard className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <span className="h-2 w-2 rounded-full bg-[var(--color-green)]" />
                Real-Time Waveform Ingestion
              </span>
              <span className="tn-font-mono text-[11px] text-[var(--text-muted)]">
                Chunk {chunk}/36
              </span>
            </div>

            <div className="flex h-20 items-end justify-between gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] px-4 py-3">
              {WAVEFORM_SNAPSHOT.map((h, i) => (
                <span
                  key={i}
                  style={{ height: `${h}%`, animationDelay: `${i * 0.06}s` }}
                  className={`flex-1 rounded-full ${
                    i % 4 === 2
                      ? 'bg-[var(--color-purple)]'
                      : i % 3 === 0
                      ? 'bg-[var(--color-cyan)]'
                      : 'bg-[var(--color-green)]'
                  } ${!isCompleted ? 'tn-eq-bar' : ''}`}
                />
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px]">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-2">
                <div className="text-[var(--text-muted)]">Speaker 01: Alex M.</div>
                <div className="font-semibold text-[var(--text-primary)]">(38%)</div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-2">
                <div className="text-[var(--text-muted)]">Speaker 02: Elena R.</div>
                <div className="font-semibold text-[var(--text-primary)]">(31%)</div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-2">
                <div className="text-[var(--text-muted)]">Speaker 03: David K.</div>
                <div className="font-semibold text-[var(--text-primary)]">(22%)</div>
              </div>
            </div>
          </GlassCard>

          {/* Inference Telemetry Stream */}
          <GlassCard className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Sparkles className="h-3.5 w-3.5 text-[var(--color-cyan)]" />
                Inference Telemetry Stream
              </span>
              <span className="tn-font-mono text-[10px] text-[var(--text-muted)]">
                cluster: us-east-inference-04
              </span>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5 tn-font-mono text-[11px] space-y-2 leading-relaxed">
              {TELEMETRY_LOGS.map((log, i) => (
                <div key={i} className={log.color}>
                  <span className="text-[var(--text-muted)]">[{log.ts}]</span> {log.level}{' '}
                  {log.text}
                </div>
              ))}
              {isCompleted && (
                <div className="text-[var(--color-green)] flex items-center gap-1.5 pt-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>[DONE] Workspace vector graph &amp; executive summary committed.</span>
                </div>
              )}
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  )
}
