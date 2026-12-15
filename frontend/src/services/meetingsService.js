import apiClient from './apiClient'

export function formatSeconds(seconds = 0) {
  const s = Math.max(0, Math.floor(seconds))
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
}

export function normalizeMeeting(apiMeeting, details = {}) {
  const durationSeconds = Math.round(apiMeeting.duration_seconds || 0)
  const mins = Math.max(1, Math.round(durationSeconds / 60))
  const totalSpeakerSec = (apiMeeting.speakers || []).reduce(
    (sum, sp) => sum + (sp.speaking_seconds || 0),
    0
  )

  const speakers = (apiMeeting.speakers || []).map((sp) => {
    const share =
      totalSpeakerSec > 0
        ? Math.round(((sp.speaking_seconds || 0) / totalSpeakerSec) * 100)
        : 100
    const initials = sp.display_name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('') || 'SP'
    return {
      id: sp.label,
      dbId: sp.id,
      name: sp.display_name,
      shortName: sp.display_name,
      role: 'Participant',
      initials,
      color: sp.color || '#9177FF',
      share,
      duration: formatSeconds(sp.speaking_seconds || 0),
    }
  })

  const summary = details.summary || null
  const summaryPoints = (summary?.points || []).map((text, idx) => ({
    code: `0${idx + 1} // KEY POINT`,
    text,
  }))

  const transcript = (details.transcript?.segments || []).map((seg) => ({
    id: seg.id,
    segmentCode: seg.segment_code,
    speakerId: seg.speaker_label,
    timestamp: formatSeconds(seg.start_time),
    seconds: Math.round(seg.start_time),
    endSeconds: Math.round(seg.end_time),
    confidence: Math.round((seg.confidence || 0.95) * 1000) / 10,
    text: seg.text,
  }))

  const actionItems = (details.actionItems || []).map((a) => ({
    id: a.id,
    meetingId: a.meeting_id,
    title: a.task,
    assignee: a.owner || 'not mentioned',
    dueDate: a.due_date || 'not mentioned',
    priority: a.priority || 'MEDIUM',
    status: a.status || 'pending',
    completed: Boolean(a.completed),
    evidenceSegmentIds: a.evidence_segment_ids || [],
    tag: a.status === 'completed' ? 'Done' : 'Pending',
  }))

  const decisions = (details.decisions || []).map((d) => {
    const firstTs = d.timestamps?.[0] ?? 0
    return {
      id: d.id,
      title: d.decision,
      badge: 'Verified Decision',
      description: d.rationale || d.decision,
      quote: d.evidence_segment_ids?.length
        ? `Evidence: ${d.evidence_segment_ids.join(', ')}`
        : 'Extracted from transcript',
      speaker: 'Meeting Consensus',
      timestamp: formatSeconds(firstTs),
      seconds: Math.round(firstTs),
    }
  })

  const createdDate = apiMeeting.created_at ? new Date(apiMeeting.created_at) : new Date()

  return {
    id: apiMeeting.id,
    title: apiMeeting.title,
    categoryBadge: apiMeeting.category_badge || 'RECORDING',
    status: apiMeeting.status,
    language: apiMeeting.language || 'auto',
    accuracy: apiMeeting.status === 'completed' ? 'AI Synthesized' : apiMeeting.status,
    dateLabel: createdDate.toLocaleString(),
    relativeDate: createdDate.toLocaleDateString(),
    durationLabel: durationSeconds > 0 ? formatSeconds(durationSeconds) : 'Processing',
    shortDuration: durationSeconds > 0 ? `${mins}m` : '—',
    durationSeconds,
    tags: apiMeeting.tags || [],
    speakers,
    audioFile: apiMeeting.audio_file || null,
    executiveSummary:
      summary?.executive_overview ||
      (summary?.points?.length ? summary.points.join(' ') : 'No summary generated yet.'),
    summaryPoints,
    dashboardBullets: summary?.points || [],
    transcript,
    actionItems,
    decisions,
    discussionPoints: decisions.map((d) => ({
      id: d.id,
      timestamp: d.timestamp,
      seconds: d.seconds,
      title: d.title,
      body: d.description,
      tags: ['Decision'],
    })),
    metrics: {
      speakerDominance: {
        value: speakers[0] ? `${speakers[0].share}%` : '—',
        detail: speakers[0]?.name || 'No speakers yet',
        progress: speakers[0]?.share || 0,
      },
      actionConversion: {
        value: `${actionItems.length} Items`,
        detail: `${actionItems.filter((a) => a.completed).length} done`,
        sub: 'Extracted from transcript',
      },
      consensusConfidence: {
        value: `${decisions.length}`,
        detail: 'Decisions logged',
        sub: 'Grounded in segments',
      },
      pacingCadence: {
        value: `${transcript.length}`,
        detail: 'Segments',
        sub: `Lang: ${apiMeeting.language || 'auto'}`,
      },
    },
  }
}

export const meetingsService = {
  async listMeetings(params = {}) {
    const { data } = await apiClient.get('/meetings', { params })
    return {
      items: (data.items || []).map((m) => normalizeMeeting(m)),
      total: data.total || 0,
      page: data.page || 1,
      pageSize: data.page_size || 20,
    }
  },

  async getMeetingWorkspace(meetingId) {
    const meetingRes = await apiClient.get(`/meetings/${meetingId}`)
    const [transcriptRes, summaryRes, actionsRes, decisionsRes] = await Promise.allSettled([
      apiClient.get(`/meetings/${meetingId}/transcript`),
      apiClient.get(`/meetings/${meetingId}/summary`),
      apiClient.get(`/meetings/${meetingId}/action-items`),
      apiClient.get(`/meetings/${meetingId}/decisions`),
    ])

    return normalizeMeeting(meetingRes.data, {
      transcript: transcriptRes.status === 'fulfilled' ? transcriptRes.value.data : null,
      summary: summaryRes.status === 'fulfilled' ? summaryRes.value.data : null,
      actionItems: actionsRes.status === 'fulfilled' ? actionsRes.value.data : [],
      decisions: decisionsRes.status === 'fulfilled' ? decisionsRes.value.data : [],
    })
  },

  async uploadAudio(file, { title = '', language = 'auto', tags = '' } = {}, onProgress) {
    const formData = new FormData()
    formData.append('file', file)
    if (title) formData.append('title', title)
    formData.append('language', language)
    if (tags) formData.append('tags', tags)

    const { data } = await apiClient.post('/meetings/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 300000,
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) {
          onProgress(Math.round((evt.loaded * 100) / evt.total))
        }
      },
    })
    return data
  },

  async deleteMeeting(meetingId) {
    const { data } = await apiClient.delete(`/meetings/${meetingId}`)
    return data
  },

  async getMeetingAudioSignedUrl(meetingId, { download = false } = {}) {
    const { data } = await apiClient.get(`/meetings/${meetingId}/audio/signed-url`, {
      params: download ? { download: true } : undefined,
    })
    return data
  },

  async fetchMeetingAudioBlobUrl(meetingId) {
    const res = await apiClient.get(`/meetings/${meetingId}/audio`, {
      responseType: 'blob',
      timeout: 120000,
    })
    return URL.createObjectURL(res.data)
  },

  async getJobStatus(jobId) {
    const { data } = await apiClient.get(`/jobs/${jobId}`)
    return data
  },

  async getMeetingStatus(meetingId) {
    const { data } = await apiClient.get(`/meetings/${meetingId}/status`)
    return data
  },

  async retryJob(jobId) {
    const { data } = await apiClient.post(`/jobs/${jobId}/retry`)
    return data
  },

  async listPendingActions() {
    const { data } = await apiClient.get('/action-items/pending')
    return (data || []).map((a) => ({
      id: a.id,
      meetingId: a.meeting_id,
      title: a.task,
      owner: a.owner || 'not mentioned',
      due: a.due_date || 'not mentioned',
      priority: a.priority || 'MEDIUM',
      completed: Boolean(a.completed),
    }))
  },

  async updateActionItem(actionItemId, patch) {
    const payload = {}
    if ('title' in patch) payload.task = patch.title
    if ('assignee' in patch) payload.owner = patch.assignee
    if ('dueDate' in patch) payload.due_date = patch.dueDate
    if ('priority' in patch) payload.priority = patch.priority
    if ('completed' in patch) payload.completed = patch.completed
    const { data } = await apiClient.put(`/action-items/${actionItemId}`, payload)
    return data
  },

  async generateSummary(meetingId) {
    const { data } = await apiClient.post(`/meetings/${meetingId}/summary/generate`)
    return data
  },

  async listSummaryVoices() {
    const { data } = await apiClient.get('/meetings/summary/voices')
    return data
  },

  async speakSummary(meetingId, { voiceId = null, modelId = null, speakingRate = 1.0 } = {}) {
    const { data } = await apiClient.post(`/meetings/${meetingId}/summary/speak`, {
      voice_id: voiceId,
      model_id: modelId,
      audio_encoding: 'MP3',
      speaking_rate: speakingRate,
    })
    return data
  },

  async reprocessTranscript(meetingId) {
    const { data } = await apiClient.post(`/meetings/${meetingId}/transcript/reprocess`)
    return data
  },

  async exportDocument(meetingId, exportFormat = 'pdf', filename = null) {
    const fmt = String(exportFormat || 'pdf').toLowerCase()
    try {
      const { data } = await apiClient.post(`/meetings/${meetingId}/exports`, null, {
        params: { export_format: fmt },
      })
      if (data?.signed_url) {
        const a = document.createElement('a')
        a.href = data.signed_url
        a.download = filename || data.file_name || `talknotes-${meetingId}.${fmt}`
        a.rel = 'noopener noreferrer'
        document.body.appendChild(a)
        a.click()
        a.remove()
        return data
      }
    } catch {
      // Fallback to direct authenticated download endpoint
    }
    const response = await apiClient.get(`/meetings/${meetingId}/export/${fmt}`, {
      responseType: 'blob',
    })
    const mimeMap = {
      pdf: 'application/pdf',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      txt: 'text/plain',
    }
    const url = URL.createObjectURL(
      new Blob([response.data], { type: mimeMap[fmt] || 'application/octet-stream' })
    )
    const a = document.createElement('a')
    a.href = url
    a.download = filename || `talknotes-${meetingId}.${fmt}`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    return null
  },

  async downloadPdf(meetingId, filename = `talknotes-${meetingId}.pdf`) {
    return await this.exportDocument(meetingId, 'pdf', filename)
  },
}
