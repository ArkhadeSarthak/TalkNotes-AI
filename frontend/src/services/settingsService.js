import apiClient, { USE_MOCK_API } from './apiClient'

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

  async saveSettings(settings) {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.put('/api/settings', settings)
      return data
    }
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // Ignore storage restrictions
    }
    return settings
  },
}

