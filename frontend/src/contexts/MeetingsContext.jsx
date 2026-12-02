import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../hooks/useAppState'
import { authService } from '../services/authService'
import { meetingsService } from '../services/meetingsService'
import { MeetingsContext } from './contextRegistry'

export function MeetingsProvider({ children }) {
  const { isAuthenticated } = useAuth()
  const [meetings, setMeetings] = useState([])
  const [pendingActions, setPendingActions] = useState([])
  const [stats, setStats] = useState(null)
  const [selectedMeetingId, setSelectedMeetingId] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const refreshMeetings = useCallback(async () => {
    if (!isAuthenticated) {
      setMeetings([])
      setPendingActions([])
      setStats(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [meetingsRes, actionsRes, statsRes] = await Promise.allSettled([
        meetingsService.listMeetings({ page: 1, page_size: 50 }),
        meetingsService.listPendingActions(),
        authService.fetchStats(),
      ])

      if (meetingsRes.status === 'fulfilled') {
        setMeetings(meetingsRes.value.items)
        if (meetingsRes.value.items.length > 0) {
          setSelectedMeetingId((prev) => prev || meetingsRes.value.items[0].id)
        }
      } else {
        setError(meetingsRes.reason?.message || 'Failed to load meetings from backend.')
      }

      if (actionsRes.status === 'fulfilled') {
        setPendingActions(actionsRes.value)
      }
      if (statsRes.status === 'fulfilled') {
        setStats(statsRes.value)
      }
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) refreshMeetings()
    })
    return () => {
      active = false
    }
  }, [refreshMeetings])

  const togglePendingAction = async (actionId) => {
    const target = pendingActions.find((a) => a.id === actionId)
    if (!target) return
    const nextCompleted = !target.completed
    setPendingActions((prev) =>
      prev.map((item) => (item.id === actionId ? { ...item, completed: nextCompleted } : item))
    )
    try {
      await meetingsService.updateActionItem(actionId, { completed: nextCompleted })
    } catch {
      setPendingActions((prev) =>
        prev.map((item) => (item.id === actionId ? { ...item, completed: !nextCompleted } : item))
      )
    }
  }

  const updateMeetingActionItem = async (meetingId, actionId, patch) => {
    const updated = await meetingsService.updateActionItem(actionId, patch)
    setMeetings((prev) =>
      prev.map((m) =>
        m.id !== meetingId
          ? m
          : {
              ...m,
              actionItems: m.actionItems.map((a) =>
                a.id === actionId
                  ? {
                      ...a,
                      title: updated.task,
                      assignee: updated.owner,
                      dueDate: updated.due_date,
                      priority: updated.priority,
                      completed: updated.completed,
                    }
                  : a
              ),
            }
      )
    )
  }

  const deleteMeeting = async (meetingId) => {
    await meetingsService.deleteMeeting(meetingId)
    setMeetings((prev) => prev.filter((m) => m.id !== meetingId))
    await refreshMeetings()
  }

  const activeMeeting = meetings.find((m) => m.id === selectedMeetingId) || meetings[0] || null

  return (
    <MeetingsContext.Provider
      value={{
        meetings,
        activeMeeting,
        selectedMeetingId,
        setSelectedMeetingId,
        pendingActions,
        stats,
        loading,
        error,
        refreshMeetings,
        togglePendingAction,
        updateMeetingActionItem,
        deleteMeeting,
      }}
    >
      {children}
    </MeetingsContext.Provider>
  )
}
