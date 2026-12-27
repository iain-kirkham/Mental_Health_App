'use client'

import { useState } from 'react'
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragOverEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CHANNEL_COLORS } from '@/lib/channel-color'
import { cn } from '@/lib/utils'

type SampleTask = { id: string; title: string; minutes: number; category: string; color: string }

const DAYS = ['Today', 'Tomorrow', 'The day after'] as const
type Day = (typeof DAYS)[number]
type Board = Record<Day, SampleTask[]>

const START: Board = {
  Today: [
    { id: 'slides', title: 'Finish the slides', minutes: 90, category: 'work', color: 'Blue' },
    { id: 'shop', title: 'Food shop', minutes: 40, category: 'home', color: 'Green' },
    { id: 'spanish', title: 'Practise Spanish', minutes: 25, category: 'learning', color: 'Mauve' },
  ],
  Tomorrow: [
    { id: 'garage', title: 'Call the garage', minutes: 15, category: 'home', color: 'Green' },
    { id: 'walk', title: 'Long walk', minutes: 60, category: 'health', color: 'Peach' },
  ],
  'The day after': [{ id: 'notes', title: 'Write up the notes', minutes: 30, category: 'work', color: 'Blue' }],
}

function formatTotal(tasks: SampleTask[]) {
  const total = tasks.reduce((sum, task) => sum + task.minutes, 0)
  const hours = Math.floor(total / 60)
  const minutes = total % 60
  return [hours > 0 && `${hours}h`, (minutes > 0 || hours === 0) && `${minutes}m`].filter(Boolean).join(' ')
}

/** The day itself, or the day of the Task with this id. */
function dayOf(board: Board, id: string) {
  return DAYS.find((day) => day === id || board[day].some((task) => task.id === id))
}

/** Moves a Task to where another Task is, or to the end of a day. */
function move(board: Board, id: string, overId: string): Board {
  const from = dayOf(board, id)
  const to = dayOf(board, overId)
  if (!from || !to || id === overId) return board

  const oldIndex = board[from].findIndex((task) => task.id === id)
  const overIndex = board[to].findIndex((task) => task.id === overId)
  if (from === to) return overIndex < 0 ? board : { ...board, [to]: arrayMove(board[to], oldIndex, overIndex) }

  const target = [...board[to]]
  target.splice(overIndex < 0 ? target.length : overIndex, 0, board[from][oldIndex])
  return { ...board, [from]: board[from].filter((task) => task.id !== id), [to]: target }
}

/** Phones hide the last day, so nothing can be dropped there. */
const closestVisible: CollisionDetection = (args) =>
  closestCorners({
    ...args,
    droppableContainers: args.droppableContainers.filter(({ id }) => args.droppableRects.get(id)?.width),
  })

function Card({ task, lifted }: { task: SampleTask; lifted?: boolean }) {
  const color = CHANNEL_COLORS.find((entry) => entry.name === task.color)!
  return (
    <div className="rounded-md bg-card">
      <div className={cn('rounded-md border p-3', color.cardBorder, color.cardFill, lifted && 'shadow-lg')}>
        <p className="text-sm leading-snug text-foreground">{task.title}</p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-1 text-xs">
          <span className="tabular-nums text-muted-foreground">{formatTotal([task])}</span>
          <span className={cn('rounded-full px-2 py-0.5 font-medium', color.pill)}>#{task.category}</span>
        </div>
      </div>
    </div>
  )
}

function DraggableCard({ task }: { task: SampleTask }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(isDragging && 'opacity-30')}
    >
      <div
        {...attributes}
        {...listeners}
        className="cursor-grab select-none rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Card task={task} />
      </div>
    </li>
  )
}

function DayList({ day, tasks }: { day: Day; tasks: SampleTask[] }) {
  const { setNodeRef } = useDroppable({ id: day })
  return (
    <section aria-label={day} className={cn('min-w-0 flex-col', day === 'The day after' ? 'hidden sm:flex' : 'flex')}>
      <div className="flex items-baseline justify-between gap-2 px-1 text-sm">
        <h3 className="font-semibold text-foreground">{day}</h3>
        <span className="tabular-nums text-muted-foreground">{formatTotal(tasks)}</span>
      </div>
      <SortableContext items={tasks.map((task) => task.id)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="mt-3 flex min-h-72 flex-1 flex-col gap-2">
          {tasks.map((task) => (
            <DraggableCard key={task.id} task={task} />
          ))}
        </ul>
      </SortableContext>
    </section>
  )
}

/** A small planner to try on the home page. Nothing in it is saved. */
export default function PlannerSample() {
  const [board, setBoard] = useState(START)
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [before, setBefore] = useState(START)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // A short hold, so that swiping still scrolls the page.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  const dragged = DAYS.flatMap((day) => board[day]).find((task) => task.id === draggedId)

  const titleOf = (id: UniqueIdentifier) => DAYS.flatMap((day) => board[day]).find((task) => task.id === id)?.title
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${titleOf(active.id)}.`,
    onDragOver: ({ active, over }) => (over ? `${titleOf(active.id)} is over ${dayOf(board, String(over.id))}.` : undefined),
    onDragEnd: ({ active, over }) =>
      over ? `${titleOf(active.id)} was moved to ${dayOf(board, String(over.id))}.` : `${titleOf(active.id)} was put down.`,
    onDragCancel: ({ active }) => `${titleOf(active.id)} was put back.`,
  }

  const moveOver = ({ active, over }: DragOverEvent) => {
    if (!over) return
    // Only between days: within one, the list already shows where the Task would land.
    setBoard((current) =>
      dayOf(current, String(active.id)) === dayOf(current, String(over.id))
        ? current
        : move(current, String(active.id), String(over.id))
    )
  }

  return (
    <DndContext
      id="planner-sample"
      sensors={sensors}
      accessibility={{ announcements }}
      collisionDetection={closestVisible}
      onDragStart={({ active }) => {
        setBefore(board)
        setDraggedId(String(active.id))
      }}
      onDragOver={moveOver}
      onDragEnd={({ active, over }) => {
        if (over) setBoard((current) => move(current, String(active.id), String(over.id)))
        setDraggedId(null)
      }}
      onDragCancel={() => {
        setBoard(before)
        setDraggedId(null)
      }}
    >
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6">
        {DAYS.map((day) => (
          <DayList key={day} day={day} tasks={board[day]} />
        ))}
      </div>
      <DragOverlay>{dragged && <Card task={dragged} lifted />}</DragOverlay>
    </DndContext>
  )
}
