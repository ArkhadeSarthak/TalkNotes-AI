import { useState } from 'react'
import { Check, Flag, Pencil, Trash2, X } from 'lucide-react'
import { SelectField } from '../common/SelectField'
import { StatusBadge } from '../common/StatusBadge'

export function ActionItemCard({ item, onToggle, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false)
  const [draftTitle, setDraftTitle] = useState(item.title)
  const [draftAssignee, setDraftAssignee] = useState(item.assignee)
  const [draftDue, setDraftDue] = useState(item.dueDate)
  const [draftPriority, setDraftPriority] = useState(item.priority || 'MEDIUM')

  const saveEdit = (e) => {
    e.preventDefault()
    if (!draftTitle.trim()) return
    onUpdate?.(item.id, {
      title: draftTitle.trim(),
      assignee: draftAssignee.trim() || item.assignee,
      dueDate: draftDue.trim() || item.dueDate,
      priority: draftPriority,
    })
    setEditing(false)
  }

  if (editing) {
    return (
      <form
        onSubmit={saveEdit}
        className="rounded-xl border border-[var(--color-purple-border)] bg-[var(--bg-card-secondary)] p-4 space-y-3"
      >
        <input
          type="text"
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
          className="tn-input text-xs"
          aria-label="Task description"
          autoFocus
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={draftAssignee}
            onChange={(e) => setDraftAssignee(e.target.value)}
            className="tn-input text-xs"
            placeholder="Assignee"
            aria-label="Assignee"
          />
          <input
            type="text"
            value={draftDue}
            onChange={(e) => setDraftDue(e.target.value)}
            className="tn-input text-xs"
            placeholder="Due date"
            aria-label="Due date"
          />
          <SelectField
            icon={Flag}
            size="sm"
            wrapperClassName="w-full"
            name="action_priority"
            value={draftPriority}
            onChange={(e) => setDraftPriority(e.target.value)}
            aria-label="Priority"
          >
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </SelectField>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="tn-btn-secondary text-xs py-1 px-2.5"
          >
            <X className="h-3.5 w-3.5" />
            <span>Cancel</span>
          </button>
          <button type="submit" className="tn-btn-primary text-xs py-1 px-2.5">
            <Check className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>
        </div>
      </form>
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-secondary)] p-3.5 hover:border-[var(--border-strong)] transition-colors">
      <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
        <input
          type="checkbox"
          checked={item.completed}
          onChange={() => onToggle?.(item.id)}
          className="mt-0.5 h-4 w-4 rounded border-[var(--border-strong)]"
        />
        <div className="min-w-0">
          <div
            className={`text-xs sm:text-sm font-medium ${
              item.completed ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
            }`}
          >
            {item.title}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
            <span>Due {item.dueDate}</span>
            <span>•</span>
            <span>{item.tag}</span>
            <StatusBadge tone={item.priority === 'HIGH' ? 'error' : item.priority === 'MEDIUM' ? 'cyan' : 'neutral'}>
              {item.priority}
            </StatusBadge>
          </div>
        </div>
      </label>

      <div className="flex items-center gap-2 shrink-0">
        <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
          {item.assignee}
        </span>
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label="Edit action item"
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onDelete?.(item.id)}
          aria-label="Delete action item"
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--color-error)]"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

