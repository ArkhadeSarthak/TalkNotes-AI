import apiClient from './apiClient'
import { formatSeconds } from './meetingsService'

const NOT_DISCUSSED_TEXT = 'This was not discussed in the recording.'

function normalizeCitation(c) {
  return {
    meetingId: c.meeting_id,
    meetingTitle: c.meeting_title || 'Meeting Recording',
    segmentId: c.segment_id,
    timestamp: formatSeconds(c.start_time),
    seconds: Math.round(c.start_time || 0),
    startSeconds: Number(c.start_time || 0),
    endSeconds: Number(c.end_time || 0),
    segmentEnd: formatSeconds(c.end_time),
    speaker: c.speaker_label || 'Speaker',
    quote: `"${c.text}"`,
    verified: true,
  }
}

function deriveAssistantStatus(grounded, text) {
  if (grounded) return 'verified'
  return (text || '').trim() === NOT_DISCUSSED_TEXT ? 'not_discussed' : 'conversational'
}

function normalizeMessage(msg) {
  const citations = (msg.citations || []).map(normalizeCitation)
  const firstCitation = citations[0] || null
  const status = msg.role === 'user' ? undefined : deriveAssistantStatus(msg.grounded, msg.content)
  return {
    id: msg.id,
    role: msg.role,
    time: msg.created_at ? new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
    text: msg.content,
    status,
    heading: status === 'not_discussed' ? NOT_DISCUSSED_TEXT : undefined,
    confidence: msg.grounded ? 'Grounded' : undefined,
    citations,
    citation: firstCitation,
  }
}

export const assistantService = {
  async listSessions() {
    const { data } = await apiClient.get('/chat/sessions')
    return data
  },

  async createSession({ title = 'New Query Session', scope = 'meeting', meetingId = null }) {
    const { data } = await apiClient.post('/chat/sessions', {
      title,
      scope,
      meeting_id: scope === 'meeting' ? meetingId : null,
    })
    return data
  },

  async deleteSession(sessionId) {
    await apiClient.delete(`/chat/sessions/${sessionId}`)
  },

  async getSessionMessages(sessionId) {
    const { data } = await apiClient.get(`/chat/sessions/${sessionId}/messages`)
    return (data || []).map(normalizeMessage)
  },

  async sendSessionMessage(sessionId, question) {
    const { data } = await apiClient.post(`/chat/sessions/${sessionId}/messages`, { question })
    const citations = (data.citations || []).map(normalizeCitation)
    const firstCitation = citations[0] || null
    const status = deriveAssistantStatus(data.grounded, data.answer)
    return {
      id: data.message_id || `m-${Date.now()}`,
      role: 'assistant',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status,
      heading: status === 'not_discussed' ? NOT_DISCUSSED_TEXT : undefined,
      confidence: data.grounded ? 'Grounded' : undefined,
      text: data.answer,
      citations,
      citation: firstCitation,
    }
  },
}
