import apiClient from './apiClient'
import { formatSeconds } from './meetingsService'

export const searchService = {
  async search({ query, category = 'all', language = 'all', page = 1 }) {
    const endpoint =
      category === 'transcripts'
        ? '/search/transcripts'
        : category === 'titles'
        ? '/search/meetings'
        : '/search/all'

    const { data } = await apiClient.get(endpoint, {
      params: {
        q: query,
        language: language === 'all' ? undefined : language,
        page,
        page_size: 20,
      },
    })

    const results = (data.items || []).map((item, idx) => ({
      id: `${item.meeting_id}-${item.segment_id || idx}`,
      category: item.category,
      categoryKey: item.category === 'Meeting' ? 'titles' : 'transcripts',
      meetingId: item.meeting_id,
      meetingTitle: item.meeting_title,
      date: item.created_at ? new Date(item.created_at).toLocaleDateString() : '',
      speaker: item.speaker_label || 'Participant',
      speakerFull: item.speaker_label || 'Participant',
      timestamp: item.start_time != null ? formatSeconds(item.start_time) : '00:00',
      seconds: Math.round(item.start_time || 0),
      matchConfidence: `${Math.round((item.score || 0.95) * 100)}% Match`,
      excerpt: item.excerpt,
      highlightTerm: query.trim(),
      ctaLabel: item.segment_id ? 'Jump to Audio' : 'Open in Workspace',
      ctaType: item.segment_id ? 'audio' : 'workspace',
      syncFeed: [
        {
          speaker: item.speaker_label || 'Speaker',
          time: item.start_time != null ? formatSeconds(item.start_time) : '00:00',
          active: true,
          text: item.excerpt,
        },
      ],
    }))

    return {
      results,
      totalMatches: data.total || results.length,
    }
  },
}
