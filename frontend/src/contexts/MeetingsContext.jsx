import { useState } from 'react'
import { DASHBOARD_PENDING_ACTIONS, INITIAL_MEETINGS } from '../services/mockData'
import { MeetingsContext } from './contextRegistry'

export function MeetingsProvider({ children }) {
  const [meetings, setMeetings] = useState(INITIAL_MEETINGS)
  const [pendingActions, setPendingActions] = useState(DASHBOARD_PENDING_ACTIONS)
  const [selectedMeetingId, setSelectedMeetingId] = useState(INITIAL_MEETINGS[0].id)

  const togglePendingAction = (actionId) => {
    setPendingActions((prev) =>
      prev.map((item) => (item.id === actionId ? { ...item, completed: !item.completed } : item))
    )
  }

  const toggleMeetingActionItem = (meetingId, actionId) => {
    setMeetings((prev) =>
      prev.map((m) =>
        m.id !== meetingId
          ? m
          : {
              ...m,
              actionItems: m.actionItems.map((a) =>
                a.id === actionId ? { ...a, completed: !a.completed } : a
              ),
            }
      )
    )
  }

  const updateMeetingActionItem = (meetingId, actionId, patch) => {
    setMeetings((prev) =>
      prev.map((m) =>
        m.id !== meetingId
          ? m
          : {
              ...m,
              actionItems: m.actionItems.map((a) => (a.id === actionId ? { ...a, ...patch } : a)),
            }
      )
    )
  }

  const deleteMeetingActionItem = (meetingId, actionId) => {
    setMeetings((prev) =>
      prev.map((m) =>
        m.id !== meetingId
          ? m
          : {
              ...m,
              actionItems: m.actionItems.filter((a) => a.id !== actionId),
            }
      )
    )
  }

  const addMeetingActionItem = (meetingId, item) => {
    setMeetings((prev) =>
      prev.map((m) =>
        m.id !== meetingId
          ? m
          : {
              ...m,
              actionItems: [
                {
                  id: `act-${Date.now()}`,
                  meetingId,
                  completed: false,
                  priority: 'MEDIUM',
                  dueDate: 'Nov 05',
                  tag: 'Follow-up',
                  ...item,
                },
                ...m.actionItems,
              ],
            }
      )
    )
  }

  const addUploadedMeeting = (newMeeting) => {
    setMeetings((prev) => [newMeeting, ...prev])
    setSelectedMeetingId(newMeeting.id)
  }

  const activeMeeting = meetings.find((m) => m.id === selectedMeetingId) || meetings[0]

  return (
    <MeetingsContext.Provider
      value={{
        meetings,
        activeMeeting,
        selectedMeetingId,
        setSelectedMeetingId,
        pendingActions,
        togglePendingAction,
        toggleMeetingActionItem,
        updateMeetingActionItem,
        deleteMeetingActionItem,
        addMeetingActionItem,
        addUploadedMeeting,
      }}
    >
      {children}
    </MeetingsContext.Provider>
  )
}
