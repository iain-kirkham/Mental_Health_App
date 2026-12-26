'use client'

import { useDraggable } from '@dnd-kit/core'
import { format } from 'date-fns'
import { Plus } from 'lucide-react'
import TaskCard from './TaskCard'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useRun } from '@/timer/useRun'
import { makeQueueId } from '@/lib/timeline-drag-ids'
import type { TaskResponseDTO } from '@/types'

/** Drag out onto the TimelineGrid to time-box the task; a plain click still opens the detail
 * modal since dnd-kit only starts a drag past the sensor's activation distance. */
function DraggableTaskCard({ task }: { task: TaskResponseDTO }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: makeQueueId(task.id) })

  return (
    <div ref={setNodeRef} className={isDragging ? 'opacity-40' : undefined}>
      <TaskCard task={task} dragHandleAttributes={attributes} dragHandleListeners={listeners} />
    </div>
  )
}

interface TodayColumnProps {
  date: Date
  tasks: TaskResponseDTO[]
  isLoading?: boolean
  onRequestAddTask: () => void
}

/** "1:34" style hours:minutes, matching Sunsama's planned/actual readout. */
function formatHoursMinutes(totalMinutes: number) {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = Math.round(totalMinutes % 60)
  return `${hours}:${String(minutes).padStart(2, '0')}`
}

export default function TodayColumn({
  date,
  tasks,
  isLoading,
  onRequestAddTask,
}: TodayColumnProps) {
  const run = useRun()

  const plannedTotal = tasks.reduce((sum, task) => sum + (task.plannedMinutes ?? 0), 0)
  const liveExtraMinutes = run?.running && tasks.some((task) => task.id === run.taskId) ? run.unsavedSeconds / 60 : 0
  const actualTotal = tasks.reduce((sum, task) => sum + task.actualMinutes, 0) + liveExtraMinutes
  const progressPct = plannedTotal > 0 ? Math.min(100, (actualTotal / plannedTotal) * 100) : 0

  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex items-baseline justify-between gap-2 px-1">
        <div>
          <h2 className="text-lg font-semibold text-foreground">{format(date, 'EEEE')}</h2>
          <p className="text-xs text-muted-foreground">{format(date, 'MMMM d')}</p>
        </div>
        {tasks.length > 0 && (
          <span className="font-mono text-sm tabular-nums text-muted-foreground">
            {formatHoursMinutes(actualTotal)} / {formatHoursMinutes(plannedTotal)}
          </span>
        )}
      </div>

      {/* Always shown once there's something to plan against - not gated behind plannedTotal,
       * since a fresh day full of tasks with no estimate set yet would otherwise never render a
       * bar at all (silently "not working" rather than showing an empty track). */}
      {tasks.length > 0 && (
        <div
          className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={Math.round(progressPct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Actual vs. planned time today"
        >
          <div
            className={cn('h-full rounded-full transition-all duration-300 ease-in-out', plannedTotal > 0 ? 'bg-status-done' : 'bg-transparent')}
            style={{ width: plannedTotal > 0 ? `${Math.max(progressPct, actualTotal > 0 ? 2 : 0)}%` : '0%' }}
          />
        </div>
      )}

      <div className="px-1 pb-2 pt-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 w-full justify-start px-2 text-xs text-muted-foreground hover:text-foreground"
          onClick={onRequestAddTask}
          disabled={isLoading}
        >
          <Plus className="mr-1 h-3.5 w-3.5" />
          Add task
        </Button>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto px-1 pb-3">
        {isLoading ? (
          <div className="space-y-2" aria-hidden>
            <div className="h-14 animate-pulse rounded-md bg-muted/60" />
            <div className="h-14 animate-pulse rounded-md bg-muted/40" />
          </div>
        ) : tasks.length === 0 ? (
          <p className="px-1 py-4 text-xs text-muted-foreground">Nothing scheduled for today.</p>
        ) : (
          tasks.map((task) => (
            <DraggableTaskCard
              key={task.id}
              task={task}
            />
          ))
        )}
      </div>
    </div>
  )
}
