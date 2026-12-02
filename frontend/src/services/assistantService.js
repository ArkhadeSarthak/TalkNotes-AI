import apiClient, { API_BASE_URL, USE_BACKEND_CHAT } from './apiClient'

const indexedCache = new Map()

function parseTimestampToSeconds(ts) {
  if (!ts || typeof ts !== 'string') return 0
  const parts = ts.split(':').map((n) => Number(n))
  if (parts.some((n) => !Number.isFinite(n))) return 0
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  return 0
}

function findSpeakerForCitation(citation, meetings = [], fallbackMeeting = null) {
  const candidateMeetings = [
    ...meetings.filter((m) => m.title === citation.meeting_title),
    ...(fallbackMeeting ? [fallbackMeeting] : []),
    ...meetings,
  ]

  for (const mtg of candidateMeetings) {
    if (!mtg?.transcript) continue
    const match = mtg.transcript.find(
      (seg) =>
        seg.timestamp === citation.timestamp ||
        (citation.segment &&
          (citation.segment.includes(seg.text) || seg.text.includes(citation.segment)))
    )
    if (match) {
      const speaker = (mtg.speakers || []).find((s) => s.id === match.speakerId)
      if (speaker) {
        return speaker.role ? `${speaker.name} (${speaker.role})` : speaker.name
      }
    }
  }

  return 'Meeting Speaker'
}

function mapCitation(citation, meetings = [], fallbackMeeting = null) {
  const quoteText = (citation.segment || '').trim()
  return {
    meetingTitle: citation.meeting_title || fallbackMeeting?.title || 'Meeting Recording',
    timestamp: citation.timestamp || '00:00',
    seconds: parseTimestampToSeconds(citation.timestamp),
    speaker: findSpeakerForCitation(citation, meetings, fallbackMeeting),
    quote: quoteText ? `"${quoteText.replace(/^"|"$/g, '')}"` : '',
    verified: true,
  }
}

export const assistantService = {
  async indexMeeting(userId, meeting) {
    if (!meeting?.id || !Array.isArray(meeting.transcript) || meeting.transcript.length === 0) {
      return { status: 'skipped', chunks_added: 0 }
    }

    const cacheKey = `${userId}:${meeting.id}:${meeting.transcript.length}`
    if (indexedCache.has(cacheKey)) {
      return indexedCache.get(cacheKey)
    }

    const speakerMap = new Map((meeting.speakers || []).map((s) => [s.id, s.name]))
    const segments = meeting.transcript
      .filter((seg) => seg?.text?.trim())
      .map((seg) => {
        const speakerName = speakerMap.get(seg.speakerId)
        return {
          start: seg.timestamp || '00:00',
          text: speakerName ? `${speakerName}: ${seg.text.trim()}` : seg.text.trim(),
        }
      })

    if (segments.length === 0) {
      return { status: 'skipped', chunks_added: 0 }
    }

    const promise = apiClient
      .post('/chat/index', {
        user_id: userId,
        meeting_id: meeting.id,
        meeting_title: meeting.title || 'Untitled Meeting',
        segments,
      })
      .then((res) => res.data)
      .catch((err) => {
        indexedCache.delete(cacheKey)
        throw err
      })

    indexedCache.set(cacheKey, promise)
    return promise
  },

  async ensureMeetingsIndexed(userId, meetings = []) {
    const valid = meetings.filter((m) => m?.id && Array.isArray(m.transcript) && m.transcript.length > 0)
    if (valid.length === 0) return
    await Promise.all(valid.map((m) => this.indexMeeting(userId, m)))
  },

  async query({ userId = 'usr_alex_01', userName = null, question, scope, meeting, meetings = [] }) {
    if (USE_BACKEND_CHAT) {
      const targetMeetings =
        scope === 'this' && meeting
          ? [meeting]
          : meetings.length > 0
          ? meetings
          : meeting
          ? [meeting]
          : []

      await this.ensureMeetingsIndexed(userId, targetMeetings)

      const { data } = await apiClient.post(
        '/chat/text',
        {
          user_id: userId,
          user_name: userName,
          question,
          meeting_id: scope === 'this' ? meeting?.id || null : null,
        },
        { timeout: 60000 }
      )

      const citations = Array.isArray(data?.citations) ? data.citations : []
      const answerText = (data?.answer || '').trim() || 'Not discussed in this recording.'

      if (data?.is_conversational) {
        return {
          id: `m-${Date.now()}`,
          role: 'assistant',
          status: 'conversational',
          text: answerText,
        }
      }

      if (citations.length === 0 || answerText === 'Not discussed in this recording.') {
        return {
          id: `m-${Date.now()}`,
          role: 'assistant',
          status: 'not_discussed',
          heading: 'Not discussed in this recording.',
          text: answerText,
        }
      }

      const mappedCitations = citations.map((c) => mapCitation(c, meetings, meeting))

      return {
        id: `m-${Date.now()}`,
        role: 'assistant',
        status: 'verified',
        confidence: 'Gemini RAG',
        text: answerText,
        citation: mappedCitations[0],
        citations: mappedCitations,
      }
    }

    await new Promise((r) => setTimeout(r, 650))
    const q = question.toLowerCase()

    if (q.includes('budget') || q.includes('h100') || q.includes('45,000') || q.includes('gpu')) {
      return {
        id: `m-${Date.now()}`,
        role: 'assistant',
        status: 'verified',
        confidence: '99.2%',
        text: 'During the meeting, David S. formally approved a $45,000 monthly burst budget specifically for dedicated H100 GPU inference instances to support sub-1.2s transcription latency across the Q3 beta expansion.',
        highlights: ['David S.', '$45,000 monthly burst budget'],
        citation: {
          meetingTitle: meeting?.title || 'Q3 Product Roadmap & AI Agent Strategy',
          timestamp: '39:50',
          seconds: 2390,
          segmentEnd: '40:24',
          speaker: 'David S. (VP Infrastructure)',
          quote: '"David approved the $45,000 monthly burst pool for H100 inference instances to sustain predicted Q3 beta query surges without queuing drops."',
          verified: true,
        },
      }
    }

    return {
      id: `m-${Date.now()}`,
      role: 'assistant',
      status: 'not_discussed',
      heading: 'Not discussed in this recording.',
      text: 'This topic was not raised in the transcript.',
    }
  },

  async voiceQuery({
    userId = 'usr_alex_01',
    userName = null,
    audioBlob,
    filename = 'voice_query.webm',
    meetingId = null,
    meeting = null,
    meetings = [],
  }) {
    const targetMeetings =
      meetingId && meeting
        ? [meeting]
        : meetings.length > 0
        ? meetings
        : meeting
        ? [meeting]
        : []

    await this.ensureMeetingsIndexed(userId, targetMeetings)

    const formData = new FormData()
    formData.append('user_id', userId)
    if (userName) {
      formData.append('user_name', userName)
    }
    if (meetingId) {
      formData.append('meeting_id', meetingId)
    }
    formData.append('audio_file', audioBlob, filename)

    const { data } = await apiClient.post('/chat/voice', formData, { timeout: 60000 })

    const rawAudioUrl = data?.audio_url || ''
    const audioUrl = rawAudioUrl
      ? rawAudioUrl.startsWith('http')
        ? rawAudioUrl
        : `${API_BASE_URL}${rawAudioUrl}`
      : ''

    const mappedCitations = (Array.isArray(data?.citations) ? data.citations : []).map((c) =>
      mapCitation(c, meetings, meeting)
    )

    return {
      transcribedQuestion: data?.transcribed_question || '',
      answer: data?.answer || 'Not discussed in this recording.',
      citations: mappedCitations,
      audioUrl,
    }
  },
}
