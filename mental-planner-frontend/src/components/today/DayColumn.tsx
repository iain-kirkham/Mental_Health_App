'use client'

import { useDroppable } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { format, isToday } from 'date-fns'
import { Plus } from 'lucide-react'
import TaskCard from './TaskCard'
import { Button } from '@/components/ui/button'
import { cn, formatHoursAndMinutes } from '@/lib/utils'
import type { TaskResponseDTO } from '@/types'

interface DayColumnProps {
  dateKey: string
  date: Date
  tasks: TaskResponseDTO[]
  isLoading?: boolean
  onRequestAddTask: (dateKey: string) => void
}

interface SortableTaskCardProps {
  task: TaskResponseDTO
  dateKey: string
}

function SortableTaskCard({ task, dateKey }: SortableTaskCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: String(task.id),
    data: { dateKey },
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  }

  return (
    <div ref={setNodeRef} style={style}>
      <TaskCard task={task} dragHandleAttributes={attributes} dragHandleListeners={listeners} />
    </div>
  )
}

const WORKLOAD_WARN_MINUTES = 8 * 60

export default function DayColumn({
  dateKey,
  date,
  tasks,
  isLoading,
  onRequestAddTask,
}: DayColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: dateKey })
  const today = isToday(date)

  const workloadMinutes = tasks.reduce((sum, task) => sum + (task.plannedMinutes ?? 0), 0)
  const overloaded = workloadMinutes > WORKLOAD_WARN_MINUTES

  return (
    <section
      ref={setNodeRef}
      aria-label={format(date, 'EEEE d MMMM')}
      aria-current={today ? 'date' : undefined}
      className={cn(
        'flex h-full min-w-0 flex-col rounded-lg px-1 py-3 transition-colors',
        today && 'bg-card px-3 shadow-md',
        isOver && 'bg-primary/10'
      )}
    >
      <div className={cn('flex flex-wrap items-baseline justify-between gap-x-2 px-1', today ? 'pb-3' : 'pb-2')}>
        <h2 className={cn('text-foreground', today ? 'text-2xl font-semibold tracking-tight' : 'text-sm font-medium')}>
          {format(date, today ? 'EEEE d' : 'EEE d')}
        </h2>
        {workloadMinutes > 0 && (
          <span
            title={overloaded ? 'More than 8 hours planned' : 'Planned'}
            className={cn('text-xs text-muted-foreground', overloaded && 'rounded-full bg-chart-4/20 px-2 py-0.5 text-foreground')}
          >
            {formatHoursAndMinutes(workloadMinutes)}
          </span>
        )}
      </div>

      <div className="min-h-0 space-y-2 overflow-y-auto pb-1">
        {isLoading ? (
          <div className="space-y-2" aria-hidden>
            <div className="h-14 animate-pulse rounded-md bg-muted/60" />
            <div className="h-14 animate-pulse rounded-md bg-muted/40" />
          </div>
        ) : (
          <SortableContext items={tasks.map((task) => String(task.id))} strategy={verticalListSortingStrategy}>
            {tasks.map((task) => (
              <SortableTaskCard key={task.id} task={task} dateKey={dateKey} />
            ))}
          </SortableContext>
        )}
      </div>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="mt-1 h-8 shrink-0 justify-start gap-1.5 px-1.5 text-xs text-muted-foreground hover:text-foreground"
        onClick={() => onRequestAddTask(dateKey)}
        disabled={isLoading}
      >
        <Plus aria-hidden="true" />
        Add task
      </Button>
    </section>
  )
}
