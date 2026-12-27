'use client'

import { useState, type ReactNode } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { TIMELINE_DROPPABLE_ID } from '@/components/today/TimelineGrid'
import { useChannelColor } from '@/hooks/useChannelColor'
import { placeAt, stretchBy } from '@/lib/time-box'
import { parseDragId } from '@/lib/timeline-drag-ids'
import { cn } from '@/lib/utils'
import { useTaskActions } from '@/tasks/taskActions'
import type { TaskResponseDTO } from '@/types'

/** Same normal-border category coloring as TaskCard and the timeline blocks. */
function DragGhost({ task }: { task: TaskResponseDTO }) {
  const channelColor = useChannelColor(task.category)
  return (
    <div className="max-w-52 rounded-md bg-card shadow-lg">
      <div
        className={cn(
          'rounded-md border px-2.5 py-1.5 text-sm font-medium text-foreground',
          task.category ? cn(channelColor.cardBorder, channelColor.cardFill) : 'border-border'
        )}
      >
        {task.title || 'Untitled task'}
      </div>
    </div>
  )
}

interface TimeBoxingProps {
  date: Date
  tasks: TaskResponseDTO[]
  /** A Task was picked up, so the grid needs to be visible to drop it on. */
  onPickUp: () => void
  children: ReactNode
}

/** Lets the Tasks in the TodayColumn and TimelineGrid inside it be dragged onto the grid, moved
 * around it and resized. */
export default function TimeBoxing({ date, tasks, onPickUp, children }: TimeBoxingProps) {
  const { updateTask } = useTaskActions()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const [draggedTask, setDraggedTask] = useState<TaskResponseDTO | null>(null)
  const findTask = (id: number) => tasks.find((task) => task.id === id) ?? null

  const handleDragStart = ({ active }: DragStartEvent) => {
    const { kind, taskId } = parseDragId(String(active.id))
    if (kind === 'resize') return
    onPickUp()
    setDraggedTask(findTask(taskId))
  }

  const handleDragEnd = ({ active, over, delta }: DragEndEvent) => {
    setDraggedTask(null)
    const { kind, taskId } = parseDragId(String(active.id))
    const task = findTask(taskId)
    if (!task) return

    if (kind === 'resize') {
      const changes = stretchBy(task, delta.y)
      if (changes) updateTask(taskId, changes)
      return
    }

    const dropped = active.rect.current.translated
    if (over?.id !== TIMELINE_DROPPABLE_ID || !dropped) return
    updateTask(taskId, placeAt(task, dropped.top - over.rect.top, date))
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDraggedTask(null)}
    >
      {children}
      <DragOverlay>{draggedTask ? <DragGhost task={draggedTask} /> : null}</DragOverlay>
    </DndContext>
  )
}
