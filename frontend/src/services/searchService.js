import apiClient, { USE_MOCK_API } from './apiClient'
import { SEARCH_CORPUS_ITEMS } from './mockData'

export const searchService = {
  async search({ query, category = 'all', speaker = 'all', dateRange = '30d' }) {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.get('/api/search', {
        params: { q: query, category, speaker, date_range: dateRange },
      })
      return data
    }

    const q = (query || '').trim().toLowerCase()
    let results = [...SEARCH_CORPUS_ITEMS]

    // Support speaker:Name filter syntax shown in protip
    const speakerMatch = q.match(/speaker:([^\s]+)/)
    const cleanQuery = q.replace(/speaker:[^\s]+/g, '').replace(/before:[^\s]+/g, '').trim()

    if (speakerMatch) {
      const s = speakerMatch[1]
      results = results.filter(
        (item) =>
          item.speaker.toLowerCase().includes(s) || item.speakerFull.toLowerCase().includes(s)
      )
    }

    if (speaker && speaker !== 'all') {
      results = results.filter((item) => item.speaker.toLowerCase().includes(speaker.toLowerCase()))
    }

    if (category && category !== 'all') {
      results = results.filter((item) => item.categoryKey === category)
    }

    if (cleanQuery) {
      results = results.filter(
        (item) =>
          item.meetingTitle.toLowerCase().includes(cleanQuery) ||
          item.excerpt.toLowerCase().includes(cleanQuery) ||
          item.speakerFull.toLowerCase().includes(cleanQuery) ||
          item.category.toLowerCase().includes(cleanQuery)
      )
    }

    return {
      results,
      latencyMs: 14,
      totalMatches: cleanQuery === 'budget' && category === 'all' ? 18 : results.length,
    }
  },
}

