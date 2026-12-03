import apiClient, { API_BASE_URL, TOKEN_STORAGE_KEY, getStoredToken } from './apiClient'

export const voiceService = {
  async listVoices() {
    const { data } = await apiClient.get('/voice/voices')
    return data
  },

  async transcribe(audioBlob, language = 'auto') {
    const formData = new FormData()
    formData.append('file', audioBlob, 'voice-input.wav')
    formData.append('language', language)
    const { data } = await apiClient.post('/voice/transcribe', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },

  async askWithAudio(audioBlob, { meetingId = null, language = 'auto', voiceId = null } = {}) {
    const formData = new FormData()
    formData.append('file', audioBlob, 'voice-question.wav')
    if (meetingId) formData.append('meeting_id', meetingId)
    formData.append('language', language)
    if (voiceId) formData.append('voice_id', voiceId)
    const { data } = await apiClient.post('/voice/ask', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },

  async synthesize(
    text,
    {
      language = 'en',
      voiceId = null,
      modelId = null,
      audioEncoding = 'MP3',
      speakingRate = 1.0,
    } = {}
  ) {
    const { data } = await apiClient.post('/voice/synthesize', {
      text,
      language,
      voice_id: voiceId,
      model_id: modelId,
      audio_encoding: audioEncoding,
      speaking_rate: speakingRate,
    })
    return data
  },

  async streamAudioBlobUrl(
    text,
    {
      language = 'en',
      voiceId = null,
      modelId = null,
      audioEncoding = 'MP3',
      speakingRate = 1.0,
    } = {}
  ) {
    const token = getStoredToken(TOKEN_STORAGE_KEY)
    const resp = await fetch(`${API_BASE_URL}/voice/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        text,
        language,
        voice_id: voiceId,
        model_id: modelId,
        audio_encoding: audioEncoding,
        speaking_rate: speakingRate,
      }),
    })
    if (!resp.ok) {
      let detail = 'Unable to stream Cartesia TTS audio.'
      try {
        const err = await resp.json()
        detail = err?.detail || detail
      } catch {
        // Ignore parse error
      }
      throw new Error(detail)
    }
    const blob = await resp.blob()
    return URL.createObjectURL(blob)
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
