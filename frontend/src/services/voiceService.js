import apiClient, { API_BASE_URL, TOKEN_STORAGE_KEY, getStoredToken } from './apiClient'

export const voiceService = {
  async transcribe(audioBlob, language = 'auto') {
    const formData = new FormData()
    formData.append('file', audioBlob, 'voice-input.wav')
    formData.append('language', language)
    const { data } = await apiClient.post('/voice/transcribe', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },

  async askWithAudio(audioBlob, { meetingId = null, language = 'auto' } = {}) {
    const formData = new FormData()
    formData.append('file', audioBlob, 'voice-question.wav')
    if (meetingId) formData.append('meeting_id', meetingId)
    formData.append('language', language)
    const { data } = await apiClient.post('/voice/ask', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },

  async synthesize(text, language = 'en') {
    const { data } = await apiClient.post('/voice/synthesize', { text, language })
    return data
  },

  async fetchAudioBlobUrl(relativeAudioUrl) {
    const token = getStoredToken(TOKEN_STORAGE_KEY)
    const cleanPath = relativeAudioUrl.replace(/^\/api\/v1/, '')
    const resp = await fetch(`${API_BASE_URL}${cleanPath}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (!resp.ok) throw new Error('Unable to stream synthesized voice audio.')
    const blob = await resp.blob()
    return URL.createObjectURL(blob)
  },
}

