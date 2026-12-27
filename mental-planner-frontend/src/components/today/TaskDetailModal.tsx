'use client'

import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { Dialog, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Checkbox, CHECKED_DONE } from '@/components/ui/checkbox'
import DatePickerButton from './DatePickerButton'
import DueDatePicker from './DueDatePicker'
import SortingField from './SortingField'
import CategoryColorPicker from './CategoryColorPicker'
import { CategoryField, GrowingTextarea, TaskSheet, TITLE_TEXT } from './TaskSheet'
import TaskTimePanel from './TaskTimePanel'
import { cn, formatHoursAndMinutes } from '@/lib/utils'
import { useTaskActions } from '@/tasks/taskActions'
import type { SubtaskResponseDTO, TaskResponseDTO } from '@/types'

interface TaskDetailModalProps {
  task: TaskResponseDTO | null
  open: boolean
  onOpenChange: (open: boolean) => void
}


function SubtaskRow({
  subtask,
  onToggle,
  onDelete,
  onUpdate,
}: {
  subtask: SubtaskResponseDTO
  onToggle: (completed: boolean) => void
  onDelete: () => void
  onUpdate: (changes: { title?: string; plannedMinutes?: number | null }) => void
}) {
  const [editingMinutes, setEditingMinutes] = useState(false)
  const [minutesValue, setMinutesValue] = useState(subtask.plannedMinutes != null ? String(subtask.plannedMinutes) : '')

  const commitMinutes = () => {
    setEditingMinutes(false)
    const next = minutesValue.trim() === '' ? null : Math.max(0, Number(minutesValue) || 0)
    if (next !== subtask.plannedMinutes) onUpdate({ plannedMinutes: next })
  }

  return (
    <div
      className={cn(
        'group flex items-center gap-2.5 transition-opacity duration-300 ease-in-out',
        subtask.completed ? 'opacity-60' : 'opacity-100'
      )}
    >
      <Checkbox
        checked={subtask.completed}
        onCheckedChange={(checked) => onToggle(checked === true)}
        className={cn('h-4 w-4 rounded-full', CHECKED_DONE)}
      />
      <input
        defaultValue={subtask.title}
        aria-label={`Subtask: ${subtask.title}`}
        onBlur={(event) => {
          const trimmed = event.target.value.trim()
          if (trimmed && trimmed !== subtask.title) onUpdate({ title: trimmed })
        }}
        className={cn(
          'min-w-0 flex-1 border-none bg-transparent p-0 text-sm outline-none transition-colors duration-300 ease-in-out focus-visible:ring-0',
          subtask.completed ? 'text-muted-foreground line-through' : 'text-foreground'
        )}
      />
      {editingMinutes ? (
        <Input
          type="number"
          min={0}
          autoFocus
          value={minutesValue}
          onChange={(event) => setMinutesValue(event.target.value)}
          onBlur={commitMinutes}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commitMinutes()
          }}
          className="h-6 w-14 rounded-sm border-none bg-muted/50 px-1.5 text-right text-xs shadow-none focus-visible:ring-1"
        />
      ) : (
        <button
          type="button"
          onClick={() => setEditingMinutes(true)}
          className="shrink-0 rounded-sm px-1 text-xs text-muted-foreground hover:bg-muted/50 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
        >
          {subtask.plannedMinutes != null ? formatHoursAndMinutes(subtask.plannedMinutes) : 'Add time'}
        </button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-6 w-6 shrink-0 pointer-coarse:h-9 pointer-coarse:w-9 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
        onClick={onDelete}
        aria-label="Delete subtask"
      >
        <X className="h-3 w-3" />
      </Button>
    </div>
  )
}

function TaskDetailForm({ task, onClose }: { task: TaskResponseDTO; onClose: () => void }) {
  const { updateTask, moveTask, removeTask, setTaskCompletion, addSubtask, updateSubtask, removeSubtask } = useTaskActions()
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description ?? '')
  const [category, setCategory] = useState(task.category ?? '')
  const [subtaskTitle, setSubtaskTitle] = useState('')

  const handleTitleBlur = () => {
    const trimmed = title.trim()
    if (trimmed && trimmed !== task.title) updateTask(task.id, { title: trimmed })
  }

  const handleTitleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    event.currentTarget.blur()
  }

  const handleDescriptionBlur = () => {
    const next = description.trim() || null
    if (next !== task.description) updateTask(task.id, { description: next })
  }

  const commitCategory = () => {
    const next = category.trim() || null
    if (next !== task.category) updateTask(task.id, { category: next })
  }

  const saveNewSubtask = () => {
    if (subtaskTitle.trim()) addSubtask(task.id, subtaskTitle)
    setSubtaskTitle('')
  }

  const handleAddSubtask = (event: FormEvent) => {
    event.preventDefault()
    saveNewSubtask()
  }

  return (
    <div className="space-y-6">
      <DialogTitle className="sr-only">{task.title}</DialogTitle>

      <div className="flex flex-wrap items-center gap-1 pr-8">
        <CategoryField value={category} onChange={setCategory} onCommit={commitCategory} />
        {task.category && <CategoryColorPicker category={task.category} />}
        <DatePickerButton value={task.scheduledDate} onChange={(dateKey) => moveTask(task.id, dateKey)} />
        <DueDatePicker value={task.dueDate} onChange={(dueDate) => updateTask(task.id, { dueDate })} />
      </div>
      <SortingField task={task} onChange={(changes) => updateTask(task.id, changes)} />

      <div className="flex items-start gap-3">
        <Checkbox
          checked={task.completed}
          onCheckedChange={(checked) => setTaskCompletion(task.id, checked === true)}
          aria-label="Done"
          className={cn('mt-0.5 h-6 w-6 rounded-full sm:mt-1.5', CHECKED_DONE)}
        />
        <GrowingTextarea
          value={title}
          onChange={(event) => setTitle(event.target.value.replace(/\n/g, ' '))}
          onBlur={handleTitleBlur}
          onKeyDown={handleTitleKeyDown}
          className={cn(TITLE_TEXT, task.completed && 'text-muted-foreground line-through')}
          aria-label="Task title"
        />
      </div>

      <TaskTimePanel task={task} />

      <div className="space-y-2.5">
        {task.subtasks.map((subtask) => (
          <SubtaskRow
            key={subtask.id}
            subtask={subtask}
            onToggle={(completed) => updateSubtask(task.id, subtask.id, { completed })}
            onDelete={() => removeSubtask(task.id, subtask.id)}
            onUpdate={(changes) => updateSubtask(task.id, subtask.id, changes)}
          />
        ))}
        <form onSubmit={handleAddSubtask} className="flex items-center gap-2.5">
          <Plus className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            value={subtaskTitle}
            onChange={(event) => setSubtaskTitle(event.target.value)}
            onBlur={saveNewSubtask}
            placeholder="Add subtask"
            aria-label="Add subtask"
            className="min-w-0 flex-1 border-none bg-transparent p-0 text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
        </form>
      </div>

      <GrowingTextarea
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        onBlur={handleDescriptionBlur}
        placeholder="Write notes"
        aria-label="Notes"
        className="min-h-20 text-sm leading-relaxed"
      />

      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="-ml-3 text-muted-foreground hover:text-destructive"
        onClick={() => {
          removeTask(task.id)
          onClose()
        }}
      >
        <Trash2 aria-hidden="true" />
        Delete
      </Button>
    </div>
  )
}

export default function TaskDetailModal({ task, open, onOpenChange }: TaskDetailModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <TaskSheet category={task?.category ?? null}>
        {task && <TaskDetailForm key={task.id} task={task} onClose={() => onOpenChange(false)} />}
      </TaskSheet>
    </Dialog>
  )
}
