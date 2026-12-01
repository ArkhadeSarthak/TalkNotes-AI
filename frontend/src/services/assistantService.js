import apiClient, { USE_MOCK_API } from './apiClient'

export const assistantService = {
  async query({ question, scope, meeting }) {
    if (!USE_MOCK_API) {
      const { data } = await apiClient.post('/api/chat/query', {
        question,
        scope,
        meeting_id: meeting?.id,
      })
      return data
    }

    await new Promise((r) => setTimeout(r, 650))
    const q = question.toLowerCase()

    // Check against meeting transcript & summary for grounded demo answers
    if (q.includes('budget') || q.includes('h100') || q.includes('45,000') || q.includes('gpu')) {
      return {
        id: `m-${Date.now()}`,
        role: 'assistant',
        status: 'verified',
        confidence: '99.2%',
        text: 'During the meeting, David S. formally approved a $45,000 monthly burst budget specifically for dedicated H100 GPU inference instances to support sub-1.2s transcription latency across the Q3 beta expansion.',
        highlights: ['David S.', '$45,000 monthly burst budget'],
        citation: {
          meetingTitle: meeting?.title || 'Q3 Product Roadmap & AI Agent Strategy',
          timestamp: '39:50',
          seconds: 2390,
          segmentEnd: '40:24',
          speaker: 'David S. (VP Infrastructure)',
          quote: '"David approved the $45,000 monthly burst pool for H100 inference instances to sustain predicted Q3 beta query surges without queuing drops."',
          verified: true,
        },
      }
    }

    if (q.includes('android') || q.includes('ios') || q.includes('pricing tier') || q.includes('marketing')) {
      return {
        id: `m-${Date.now()}`,
        role: 'assistant',
        status: 'not_discussed',
        heading: 'Not discussed in this recording.',
        text: 'The speakers covered the Q3 closed-beta timeline (Nov 15), Whisper v3 Turbo latency benchmarks, and SOC2 zero-retention requirements, but this specific topic was not raised in the transcript.',
      }
    }

    if (q.includes('latency') || q.includes('whisper') || q.includes('diarization')) {
      return {
        id: `m-${Date.now()}`,
        role: 'assistant',
        status: 'verified',
        confidence: '98.9%',
        text: 'Marcus T. confirmed Whisper v3 Turbo reduced P99 streaming latency to 240ms (under the 1.2s SLA) with 98.7% multi-speaker cross-talk diarization confidence. Priya K. is finalizing multi-speaker benchmarks by Oct 22.',
        highlights: ['Marcus T.', '240ms', '98.7%'],
        citation: {
          meetingTitle: meeting?.title || 'Q3 Product Roadmap & AI Agent Strategy',
          timestamp: '12:40',
          seconds: 760,
          segmentEnd: '13:15',
          speaker: 'Marcus T. (Staff Eng)',
          quote: '"Deploying Whisper v3 pipeline to staging cluster... We are observing 98.7% diarization confidence on multi-speaker cross-talk."',
          verified: true,
        },
      }
    }

    if (q.includes('sarah') || q.includes('security') || q.includes('soc2') || q.includes('retention')) {
      return {
        id: `m-${Date.now()}`,
        role: 'assistant',
        status: 'verified',
        confidence: '99.5%',
        text: 'Sarah Lin mandated an ephemeral zero-retention inference protocol where customer audio streams never touch persistent storage without explicit opt-in, alongside automated SOC2 Type II cryptographic log sanitization.',
        highlights: ['Sarah Lin', 'zero-retention', 'SOC2 Type II'],
        citation: {
          meetingTitle: meeting?.title || 'Q3 Product Roadmap & AI Agent Strategy',
          timestamp: '28:10',
          seconds: 1690,
          segmentEnd: '28:48',
          speaker: 'Sarah Lin (Lead Architect)',
          quote: '"Ephemeral inference is our non-negotiable standard. Customer audio streams will never touch long-term storage unless explicit opt-in is granted."',
          verified: true,
        },
      }
    }

    if (q.includes('beta') || q.includes('launch') || q.includes('freeze') || q.includes('discussed')) {
      return {
        id: `m-${Date.now()}`,
        role: 'assistant',
        status: 'verified',
        confidence: '99.4%',
        text: 'The team aligned on a hard code freeze on November 10 and opening the Autonomous Meeting Agent closed beta to 20 tier-1 enterprise workspaces on November 15, backed by a $45,000 H100 compute pool.',
        highlights: ['November 10', 'November 15', '20 tier-1 enterprise workspaces'],
        citation: {
          meetingTitle: meeting?.title || 'Q3 Product Roadmap & AI Agent Strategy',
          timestamp: '34:05',
          seconds: 2045,
          segmentEnd: '34:40',
          speaker: 'Alex Morgan (Product Lead)',
          quote: '"We lock code on the tenth, no scope creep—and open the closed beta to our first 20 tier-1 enterprise workspaces on November 15."',
          verified: true,
        },
      }
    }

    return {
      id: `m-${Date.now()}`,
      role: 'assistant',
      status: 'uncertain',
      confidence: '74.5%',
      heading: 'Partial semantic match found across workspace context.',
      text: `Based on "${meeting?.title || 'Q3 Product Roadmap & AI Agent Strategy'}", speakers primarily focused on Whisper v3 Turbo latency (<1.2s), SOC2 zero-retention enforcement, and the Nov 15 beta launch. Try narrowing your query to budget, latency, beta timeline, or security.`,
      citation: {
        meetingTitle: meeting?.title || 'Q3 Product Roadmap & AI Agent Strategy',
        timestamp: '00:42',
        seconds: 42,
        segmentEnd: '01:15',
        speaker: 'Alex Morgan (Product Lead)',
        quote: '"Today we are locking the Q3 Product Roadmap, specifically our Autonomous Meeting Agent architecture and November beta readiness."',
        verified: false,
      },
    }
  },
}

