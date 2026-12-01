import apiClient, { USE_MOCK_API } from './apiClient'
import { INITIAL_MEETINGS, DASHBOARD_PENDING_ACTIONS } from './mockData'

export const meetingsService = {
  async listMeetings() {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.get('/api/meetings')
      return data
    }
    return INITIAL_MEETINGS
  },

  async getMeeting(id) {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.get(`/api/meetings/${id}`)
      return data
    }
    return INITIAL_MEETINGS.find((m) => m.id === id) || INITIAL_MEETINGS[0]
  },

  async listPendingActions() {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.get('/api/actions/pending')
      return data
    }
    return DASHBOARD_PENDING_ACTIONS
  },

  async uploadAudio(file, options = {}, onProgress) {
    if (!USE_MOCK_API) {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('options', JSON.stringify(options))
      const { data } = await apiClient.post('/api/audio/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (onProgress && evt.total) {
            onProgress(Math.round((evt.loaded * 100) / evt.total))
          }
        },
      })
      return data
    }
    return { ok: true, simulated: true, fileName: file?.name }
  },
}

