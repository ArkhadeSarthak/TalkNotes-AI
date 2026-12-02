import apiClient from './apiClient'
import { normalizeUser } from './authService'

const SETTINGS_STORAGE_KEY = 'talknotes_workspace_settings'

export const DEFAULT_SETTINGS = {
  defaultSummaryStyle: 'Overview Executive Summary',
  transcriptionModel: 'Whisper v3 Turbo HD (Default - Sub-1.2s)',
  speakerDiarization: true,
  audioStemPreservation: false,
  primaryLanguage: 'English (US)',
  multilingualSupport: 'Auto-detect (98 languages supported)',
  compactDensity: false,
}

export const settingsService = {
  loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS
    } catch {
      return DEFAULT_SETTINGS
    }
  },

  async saveProfileAndSettings({ fullName, jobRole, preferences }) {
    const { data } = await apiClient.put('/users/me', {
      full_name: fullName,
      job_role: jobRole,
      preferences,
    })
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(preferences))
    } catch {
      // Ignore storage errors
    }
    return normalizeUser(data)
  },

  async uploadAvatar(file) {
    const formData = new FormData()
    formData.append('file', file)
    const { data } = await apiClient.post('/users/me/avatar', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return normalizeUser(data)
  },

  async removeAvatar() {
    const { data } = await apiClient.delete('/users/me/avatar')
    return normalizeUser(data)
  },

  async deleteAccount() {
    const { data } = await apiClient.delete('/users/me')
    return data
  },
}
