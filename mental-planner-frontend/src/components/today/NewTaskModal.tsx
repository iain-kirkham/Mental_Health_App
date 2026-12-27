'use client'

import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { Dialog, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import DatePickerButton from './DatePickerButton'
import DueDatePicker from './DueDatePicker'
import SortingField from './SortingField'
import { CategoryField, GrowingTextarea, TaskSheet, TITLE_TEXT } from './TaskSheet'
import { formatHoursAndMinutes } from '@/lib/utils'
import { Circle, Plus, X } from 'lucide-react'
import { useTaskActions } from '@/tasks/taskActions'
import type { TaskRequestDTO } from '@/types'

interface NewTaskModalProps {
  dateKey: string | null
  onOpenChange: (open: boolean) => void
}

function NewTaskForm({
  dateKey,
  category,
  onCategoryChange,
  onOpenChange,
}: {
  dateKey: string
  category: string
  onCategoryChange: (category: string) => void
  onOpenChange: (open: boolean) => void
}) {
  const { addTask } = useTaskActions()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [plannedMinutes, setPlannedMinutes] = useState('')
  const [editingPlanned, setEditingPlanned] = useState(false)
  const [dueDate, setDueDate] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Pick<TaskRequestDTO, 'important' | 'urgent'>>({ important: null, urgent: null })
  const [selectedDate, setSelectedDate] = useState(dateKey)
  const [subtasks, setSubtasks] = useState<string[]>([])
  const [nextSubtask, setNextSubtask] = useState('')

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim()) return

    addTask(selectedDate, title, {
      description: description.trim() || null,
      category: category.trim() || null,
      plannedMinutes: plannedMinutes.trim() === '' ? null : Math.max(0, Number(plannedMinutes)),
      dueDate,
      ...answers,
      // Including one typed but not entered yet, rather than losing it.
      subtasks: [...subtasks, nextSubtask].map((subtask) => subtask.trim()).filter(Boolean),
    })
    onOpenChange(false)
  }

  const handleTitleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      handleSubmit(event as unknown as FormEvent)
    }
  }

  const handleNextSubtaskKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault() // it would add the Task
    if (!nextSubtask.trim()) return
    setSubtasks([...subtasks, nextSubtask.trim()])
    setNextSubtask('')
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <DialogTitle className="sr-only">Add task</DialogTitle>

      <div className="flex flex-wrap items-center gap-1 pr-8">
        <CategoryField value={category} onChange={onCategoryChange} />
        <DatePickerButton value={selectedDate} onChange={setSelectedDate} />
        <DueDatePicker value={dueDate} onChange={setDueDate} />
        {editingPlanned ? (
          <Input
            type="number"
            min={0}
            autoFocus
            value={plannedMinutes}
            onChange={(event) => setPlannedMinutes(event.target.value)}
            onBlur={() => setEditingPlanned(false)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault() // it would add the Task
              setEditingPlanned(false)
            }}
            placeholder="Minutes"
            aria-label="Minutes planned"
            className="h-7 w-24 border-none bg-muted/50 px-2 text-xs shadow-none focus-visible:ring-1"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditingPlanned(true)}
            className="h-7 rounded px-2 text-xs font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {Number(plannedMinutes) > 0 ? `${formatHoursAndMinutes(Number(plannedMinutes))} planned` : 'Add planned time'}
          </button>
        )}
      </div>
      <SortingField
        task={{ category, dueDate, ...answers }}
        onChange={(changes) => setAnswers({ ...answers, ...changes })}
      />

      <GrowingTextarea
        value={title}
        onChange={(event) => setTitle(event.target.value.replace(/\n/g, ' '))}
        onKeyDown={handleTitleKeyDown}
        placeholder="Task title"
        aria-label="Task title"
        autoFocus
        className={TITLE_TEXT}
      />

      {/* Subtasks */}
      <div className="space-y-1">
        {subtasks.length > 0 && (
          <ul aria-label="Subtasks" className="space-y-1">
            {subtasks.map((subtask, index) => (
              <li key={index} className="flex items-center gap-2">
                <Circle className="h-4 w-4 shrink-0 text-muted-foreground/50" aria-hidden="true" />
                <input
                  value={subtask}
                  onChange={(event) => setSubtasks(subtasks.map((it, i) => (i === index ? event.target.value : it)))}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.preventDefault()
                  }}
                  aria-label={`Subtask ${index + 1}`}
                  className="min-w-0 flex-1 rounded-sm border-none bg-transparent px-1 py-1 text-sm text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
                <button
                  type="button"
                  onClick={() => setSubtasks(subtasks.filter((_, i) => i !== index))}
                  aria-label={`Remove subtask ${index + 1}`}
                  className="rounded-sm p-1.5 text-muted-foreground hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2">
          <Plus className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            value={nextSubtask}
            onChange={(event) => setNextSubtask(event.target.value)}
            onKeyDown={handleNextSubtaskKeyDown}
            enterKeyHint="next"
            placeholder="Add subtask"
            aria-label="Add subtask"
            className="min-w-0 flex-1 rounded-sm border-none bg-transparent px-1 py-1 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
      </div>

      <GrowingTextarea
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        placeholder="Write notes"
        aria-label="Notes"
        className="min-h-20 text-sm leading-relaxed"
      />

      <Button type="submit" disabled={!title.trim()}>
        Add task
      </Button>
    </form>
  )
}

export default function NewTaskModal({ dateKey, onOpenChange }: NewTaskModalProps) {
  // Kept here because it colors the whole window.
  const [category, setCategory] = useState('')
  const [lastDateKey, setLastDateKey] = useState(dateKey)
  if (dateKey !== lastDateKey) {
    setLastDateKey(dateKey)
    if (dateKey) setCategory('')
  }

  return (
    <Dialog open={dateKey !== null} onOpenChange={onOpenChange}>
      <TaskSheet category={category.trim() || null}>
        {dateKey && (
          <NewTaskForm
            key={dateKey}
            dateKey={dateKey}
            category={category}
            onCategoryChange={setCategory}
            onOpenChange={onOpenChange}
          />
        )}
      </TaskSheet>
    </Dialog>
  )
}
