import apiClient from './apiClient'
import { formatSeconds } from './meetingsService'

function normalizeMessage(msg) {
  const firstCitation = msg.citations?.[0]
  return {
    id: msg.id,
    role: msg.role,
    time: msg.created_at ? new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
    text: msg.content,
    status: msg.role === 'user' ? undefined : msg.grounded ? 'verified' : 'not_discussed',
    heading: !msg.grounded && msg.role === 'assistant' ? 'This was not discussed in the recording.' : undefined,
    confidence: msg.grounded ? 'Grounded' : undefined,
    citations: msg.citations || [],
    citation: firstCitation
      ? {
          meetingId: firstCitation.meeting_id,
          meetingTitle: firstCitation.meeting_title || 'Meeting Recording',
          timestamp: formatSeconds(firstCitation.start_time),
          seconds: Math.round(firstCitation.start_time || 0),
          segmentEnd: formatSeconds(firstCitation.end_time),
          speaker: firstCitation.speaker_label || 'Speaker',
          quote: `"${firstCitation.text}"`,
          verified: true,
        }
      : null,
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
    const firstCitation = data.citations?.[0]
    return {
      id: data.message_id || `m-${Date.now()}`,
      role: 'assistant',
      status: data.grounded ? 'verified' : 'not_discussed',
      heading: !data.grounded ? 'This was not discussed in the recording.' : undefined,
      confidence: data.grounded ? 'Grounded' : undefined,
      text: data.answer,
      citations: data.citations || [],
      citation: firstCitation
        ? {
            meetingId: firstCitation.meeting_id,
            meetingTitle: firstCitation.meeting_title || 'Meeting Recording',
            timestamp: formatSeconds(firstCitation.start_time),
            seconds: Math.round(firstCitation.start_time || 0),
            segmentEnd: formatSeconds(firstCitation.end_time),
            speaker: firstCitation.speaker_label || 'Speaker',
            quote: `"${firstCitation.text}"`,
            verified: true,
          }
        : null,
    }
  },
}
