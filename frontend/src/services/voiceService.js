import apiClient, { API_BASE_URL, TOKEN_STORAGE_KEY, getStoredToken } from './apiClient'

export function encodePcm16ToWavBlob(int16Chunks, sampleRate = 16000) {
  const totalSamples = int16Chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const buffer = new ArrayBuffer(44 + totalSamples * 2)
  const view = new DataView(buffer)

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i))
    }
  }

  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + totalSamples * 2, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true) // PCM header size
  view.setUint16(20, 1, true) // PCM format
  view.setUint16(22, 1, true) // Mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true) // Byte rate
  view.setUint16(32, 2, true) // Block align
  view.setUint16(34, 16, true) // Bits per sample
  writeStr(36, 'data')
  view.setUint32(40, totalSamples * 2, true)

  let offset = 44
  for (const chunk of int16Chunks) {
    for (let i = 0; i < chunk.length; i += 1) {
      view.setInt16(offset, chunk[i], true)
      offset += 2
    }
  }

  return new Blob([buffer], { type: 'audio/wav' })
}

export function downsampleFloat32ToInt16(float32Input, inputSampleRate, targetSampleRate = 16000) {
  if (!float32Input || float32Input.length === 0) return new Int16Array(0)
  if (inputSampleRate === targetSampleRate) {
    const out = new Int16Array(float32Input.length)
    for (let i = 0; i < float32Input.length; i += 1) {
      const s = Math.max(-1, Math.min(1, float32Input[i]))
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff
    }
    return out
  }

  const ratio = inputSampleRate / targetSampleRate
  const newLength = Math.max(1, Math.round(float32Input.length / ratio))
  const result = new Int16Array(newLength)
  for (let i = 0; i < newLength; i += 1) {
    const srcIdx = Math.min(float32Input.length - 1, Math.floor(i * ratio))
    const s = Math.max(-1, Math.min(1, float32Input[srcIdx]))
    result[i] = s < 0 ? s * 0x8000 : s * 0x7fff
  }
  return result
}

export const voiceService = {
  async getProviders() {
    const { data } = await apiClient.get('/voice/providers')
    return data
  },

  async listVoices(provider = null) {
    const { data } = await apiClient.get('/voice/voices', {
      params: provider ? { provider } : undefined,
    })
    return data
  },

  getLiveSttWebSocketUrl({ language = 'en', sampleRate = 16000 } = {}) {
    const token = getStoredToken(TOKEN_STORAGE_KEY) || ''
    let baseHttp = API_BASE_URL
    if (baseHttp.startsWith('/')) {
      baseHttp = `${window.location.origin}${baseHttp}`
    }
    const wsBase = baseHttp.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:').replace(/\/+$/, '')
    const params = new URLSearchParams({
      token,
      language,
      sample_rate: String(sampleRate),
    })
    return `${wsBase}/voice/live/stt?${params.toString()}`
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

  async askText(question, { meetingId = null } = {}) {
    const url = meetingId ? `/chat/meetings/${meetingId}/ask` : '/chat/ask-all'
    const { data } = await apiClient.post(url, { question })
    return data
  },

  async askWithAudio(
    audioBlob,
    { meetingId = null, language = 'auto', voiceId = null, ttsProvider = null } = {}
  ) {
    const formData = new FormData()
    formData.append('file', audioBlob, 'voice-question.wav')
    if (meetingId) formData.append('meeting_id', meetingId)
    formData.append('language', language)
    if (voiceId) formData.append('voice_id', voiceId)
    if (ttsProvider) formData.append('tts_provider', ttsProvider)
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
      ttsProvider = null,
    } = {}
  ) {
    const { data } = await apiClient.post('/voice/synthesize', {
      text,
      language,
      voice_id: voiceId,
      model_id: modelId,
      audio_encoding: audioEncoding,
      speaking_rate: speakingRate,
      tts_provider: ttsProvider,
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
      ttsProvider = null,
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
        audio_encoding: ttsProvider === 'pocket' ? 'WAV' : audioEncoding,
        speaking_rate: speakingRate,
        tts_provider: ttsProvider,
      }),
    })
    if (!resp.ok) {
      let detail = 'Unable to stream live voice audio.'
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
