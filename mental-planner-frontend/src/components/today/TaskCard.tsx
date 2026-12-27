'use client'

import { useState, type FormEvent } from 'react'
import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core'
import { Plus } from 'lucide-react'
import { Checkbox, CHECKED_DONE } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { cn, formatClock, formatSpentOfPlanned } from '@/lib/utils'
import { priorityDotClass, priorityLabel } from '@/lib/task-priority'
import { useChannelColor } from '@/hooks/useChannelColor'
import { useTaskRun } from '@/timer/useRun'
import { useTaskActions } from '@/tasks/taskActions'
import type { TaskResponseDTO } from '@/types'

interface TaskCardProps {
  task: TaskResponseDTO
  dragHandleAttributes?: DraggableAttributes
  dragHandleListeners?: DraggableSyntheticListeners
}

export default function TaskCard({
  task,
  dragHandleAttributes,
  dragHandleListeners,
}: TaskCardProps) {
  const { setTaskCompletion, updateSubtask, addSubtask, openDetail } = useTaskActions()
  const [addingSubtask, setAddingSubtask] = useState(false)
  const [subtaskTitle, setSubtaskTitle] = useState('')

  const channelColor = useChannelColor(task.category)

  const { liveActualSeconds, focus } = useTaskRun(task)
  const isTimed = liveActualSeconds !== null || (focus?.running ?? false)
  // Whole minutes, so that nothing ticks.
  const spentMinutes = liveActualSeconds === null ? task.actualMinutes : Math.floor(liveActualSeconds / 60)
  const time = formatSpentOfPlanned(spentMinutes, task.plannedMinutes ?? 0)
  // A finished Task keeps only its title and time, so that what is left stands out.
  const showSubtasks = !task.completed && (task.subtasks.length > 0 || addingSubtask)

  const handleAddSubtask = (event: FormEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (!subtaskTitle.trim()) return
    addSubtask(task.id, subtaskTitle)
    setSubtaskTitle('')
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => openDetail(task)}
      onKeyDown={(event) => {
        // Not when it comes from something inside the card.
        if (event.key === 'Enter' && event.target === event.currentTarget) openDetail(task)
      }}
      className={cn(
        'group cursor-pointer rounded-md border p-2.5 text-sm transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
        task.completed
          ? 'border-transparent py-1.5 hover:bg-muted/50'
          : cn('bg-card hover:shadow-md', task.category ? cn(channelColor.cardBorder, channelColor.cardFill) : 'border-border')
      )}
      {...dragHandleAttributes}
      {...dragHandleListeners}
    >
      <div className="flex items-start gap-2">
        <Checkbox
          checked={task.completed}
          onCheckedChange={(checked) => setTaskCompletion(task.id, checked === true)}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          aria-label="Done"
          className={cn('mt-0.5 rounded-full', CHECKED_DONE)}
        />
        <span
          className={cn(
            'line-clamp-3 min-w-0 flex-1 break-words leading-snug',
            task.completed ? 'text-muted-foreground line-through' : 'font-medium text-foreground'
          )}
        >
          {task.title || 'Untitled task'}
        </span>
        {!task.completed && task.priority !== 'NORMAL' && (
          <span
            role="img"
            className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', priorityDotClass(task.priority))}
            aria-label={`${priorityLabel(task.priority)} priority`}
            title={`${priorityLabel(task.priority)} priority`}
          />
        )}
      </div>

      {showSubtasks && (
        <div className="mt-2 flex flex-col gap-1.5 pl-6">
          {task.subtasks.map((subtask) => (
            <div key={subtask.id} className="flex items-center gap-1.5">
              <Checkbox
                checked={subtask.completed}
                onCheckedChange={(checked) => updateSubtask(task.id, subtask.id, { completed: checked === true })}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => event.stopPropagation()}
                aria-label={subtask.title}
                className={cn('h-3.5 w-3.5 rounded-full', CHECKED_DONE)}
              />
              <span
                className={cn(
                  'min-w-0 flex-1 truncate text-xs leading-snug',
                  subtask.completed ? 'text-muted-foreground line-through' : 'text-foreground'
                )}
              >
                {subtask.title}
              </span>
            </div>
          ))}

          {addingSubtask && (
            <form onSubmit={handleAddSubtask} onClick={(event) => event.stopPropagation()}>
              <Input
                autoFocus
                value={subtaskTitle}
                onChange={(event) => setSubtaskTitle(event.target.value)}
                onPointerDown={(event) => event.stopPropagation()}
                onBlur={() => {
                  if (subtaskTitle.trim()) addSubtask(task.id, subtaskTitle)
                  setSubtaskTitle('')
                  setAddingSubtask(false)
                }}
                onKeyDown={(event) => {
                  event.stopPropagation() // space would pick up the card
                  if (event.key === 'Escape') {
                    setSubtaskTitle('')
                    setAddingSubtask(false)
                  }
                }}
                placeholder="Subtask title"
                aria-label="Subtask title"
                className="h-7 border-none bg-muted/50 px-1.5 text-xs shadow-none focus-visible:ring-1"
              />
            </form>
          )}
        </div>
      )}

      <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 pl-6 text-xs text-muted-foreground', !task.completed && 'mt-1.5')}>
        {!task.completed && task.startTime && <span>{formatClock(new Date(task.startTime))}</span>}
        {(time || isTimed) && (
          <span className={cn(isTimed && 'rounded-full bg-status-active/15 px-2 py-0.5 font-medium text-foreground')}>
            {isTimed && <span className="sr-only">Timing now: </span>}
            {time ?? 'Just started'}
          </span>
        )}
        {!task.completed && (
          <>
            {task.category && (
              <span className={cn('max-w-full truncate rounded-full px-2 py-0.5 font-medium', channelColor.pill)}>#{task.category}</span>
            )}
            <button
              type="button"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation()
                setAddingSubtask(true)
              }}
              aria-label="Add subtask"
              title="Add subtask"
              className="-my-1 ml-auto rounded-sm p-1 opacity-0 hover:bg-muted/50 hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100 pointer-coarse:p-2 pointer-coarse:opacity-100"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </div>
  )
}
