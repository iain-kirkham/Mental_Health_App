'use client'

import { useLayoutEffect, useRef } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { isToday } from 'date-fns'
import { X } from 'lucide-react'
import { cn, formatClock, formatHour } from '@/lib/utils'
import { NO_DRAG } from '@/hooks/useTaskSensors'
import { useChannelColor } from '@/hooks/useChannelColor'
import { GRID_HOURS, GRID_START_HOUR, HOUR_HEIGHT, layoutOf, NOT_BOXED, offsetOf } from '@/lib/time-box'
import { makeGridId, makeResizeId } from '@/lib/timeline-drag-ids'
import { useTaskActions } from '@/tasks/taskActions'
import type { TaskResponseDTO } from '@/types'

export const TIMELINE_DROPPABLE_ID = 'timeline-grid'

interface TimelineGridProps {
  date: Date
  tasks: TaskResponseDTO[]
}

interface TimelineBlockProps {
  task: TaskResponseDTO
  top: number
  height: number
}

function TimelineBlock({ task, top, height }: TimelineBlockProps) {
  const { openDetail, updateTask } = useTaskActions()
  const start = new Date(task.startTime!)
  const end = new Date(task.endTime!)
  const channelColor = useChannelColor(task.category)
  const {
    attributes: moveAttributes,
    listeners: moveListeners,
    setNodeRef: setMoveNodeRef,
    transform: moveTransform,
    isDragging: moveIsDragging,
  } = useDraggable({ id: makeGridId(task.id) })
  const {
    attributes: resizeAttributes,
    listeners: resizeListeners,
    setNodeRef: setResizeNodeRef,
    transform: resizeTransform,
    isDragging: resizeIsDragging,
  } = useDraggable({ id: makeResizeId(task.id) })

  // The resize handle is a sibling draggable, not nested inside the move draggable's own node -
  // dnd-kit doesn't support one draggable inside another, so they share the block visually but
  // never share a DOM ancestor/descendant relationship. Only the handle actively being dragged
  // gets a non-null transform, so this is a no-op for every block except the one being resized.
  const liveHeight = Math.max(22, height + (resizeTransform?.y ?? 0))

  return (
    <div
      className="group absolute left-0 right-0 rounded-md bg-card"
      style={{
        top,
        height: liveHeight,
        transform: moveTransform ? CSS.Translate.toString(moveTransform) : undefined,
      }}
    >
      <div
        ref={setMoveNodeRef}
        {...moveAttributes}
        {...moveListeners}
        className={cn(
          liveHeight < 44 ? 'py-0.5' : 'py-1.5',
          'h-full w-full cursor-grab select-none [-webkit-touch-callout:none] overflow-hidden rounded-md border bg-card px-2.5 text-left transition-shadow hover:shadow-md active:cursor-grabbing',
          task.category ? cn(channelColor.cardBorder, channelColor.cardFill) : 'border-border',
          task.completed && 'opacity-50',
          moveIsDragging && 'z-20 opacity-60 shadow-lg'
        )}
      >
        <button type="button" onClick={() => openDetail(task)} className={cn('w-full text-left', liveHeight < 44 ? 'flex items-baseline gap-2 pr-5' : 'block')}>
          <span
            className={cn('block truncate text-sm font-medium leading-tight text-foreground', task.completed && 'line-through')}
          >
            {task.title || 'Untitled task'}
          </span>
          <span className="block shrink-0 truncate text-xs text-muted-foreground">
            {formatClock(start)} – {formatClock(end)}
          </span>
        </button>
        <button
          type="button"
          {...NO_DRAG}
          onClick={(event) => {
            event.stopPropagation()
            updateTask(task.id, NOT_BOXED)
          }}
          className="absolute right-1 top-1 rounded-sm p-0.5 text-muted-foreground opacity-0 hover:bg-muted hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
          aria-label="Remove from schedule"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      <div
        ref={setResizeNodeRef}
        {...resizeAttributes}
        {...resizeListeners}
        className={cn(
          'absolute inset-x-0 bottom-0 z-10 h-2 touch-none cursor-ns-resize rounded-b-md opacity-0 transition-opacity hover:bg-primary/60 group-hover:opacity-100',
          // Always there to be found on a touch screen, where it is also bigger: a short bar on the edge.
          'pointer-coarse:-bottom-2 pointer-coarse:h-5 pointer-coarse:bg-transparent! pointer-coarse:opacity-100',
          'pointer-coarse:after:absolute pointer-coarse:after:left-1/2 pointer-coarse:after:top-2 pointer-coarse:after:h-1 pointer-coarse:after:w-8 pointer-coarse:after:-translate-x-1/2 pointer-coarse:after:rounded-full pointer-coarse:after:bg-muted-foreground/60',
          resizeIsDragging && 'bg-primary/60 opacity-100'
        )}
        aria-label={`Resize ${task.title || 'task'}`}
      />
    </div>
  )
}

export default function TimelineGrid({ date, tasks }: TimelineGridProps) {
  const gridHeight = GRID_HOURS * HOUR_HEIGHT
  const { setNodeRef, isOver } = useDroppable({ id: TIMELINE_DROPPABLE_ID })

  const nowOffset = isToday(date) ? offsetOf(new Date()) : null

  // Opens at the time it is now, if that would be out of sight.
  const scrollerRef = useRef<HTMLDivElement>(null)
  const nowOnOpen = useRef(nowOffset)
  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    const now = nowOnOpen.current
    if (scroller && now !== null && now > scroller.clientHeight - HOUR_HEIGHT) scroller.scrollTop = now - scroller.clientHeight / 2
  }, [])

  return (
    <div ref={scrollerRef} className="h-full min-w-0 flex-1 overflow-y-auto rounded-lg bg-card py-4 shadow-md">
      <div
        ref={setNodeRef}
        className={cn('relative ml-16 mr-4 transition-colors', isOver && 'bg-primary/5')}
        style={{ height: gridHeight }}
      >
        {Array.from({ length: GRID_HOURS + 1 }, (_, i) => GRID_START_HOUR + i).map((hour, i) => (
          <div key={hour} className="absolute inset-x-0 border-t border-border/50" style={{ top: i * HOUR_HEIGHT }}>
            <span className="absolute -left-16 -top-2 w-14 text-right text-xs leading-4 tabular-nums text-muted-foreground">
              {formatHour(hour)}
            </span>
          </div>
        ))}

        {nowOffset !== null && (
          <div
            className="pointer-events-none absolute -left-1 right-0 z-10 flex -translate-y-1/2 items-center"
            aria-hidden="true"
            style={{ top: nowOffset }}
          >
            <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />
            <span className="h-0.5 flex-1 bg-primary" />
          </div>
        )}

        {tasks.map((task) => {
          const layout = layoutOf(task)
          if (!layout) return null

          return (
            <TimelineBlock key={task.id} task={task} {...layout} />
          )
        })}
      </div>
    </div>
  )
}
