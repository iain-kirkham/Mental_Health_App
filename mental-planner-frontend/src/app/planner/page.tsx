'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { useAuth } from '@clerk/nextjs'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { addDays, addWeeks, format, isSameMonth, isToday, parseISO, startOfWeek, subWeeks } from 'date-fns'
import { ChevronLeft, ChevronRight, History, ListChecks, Timer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import DayColumn from '@/components/today/DayColumn'
import TaskCard from '@/components/today/TaskCard'
import TaskDetailModal from '@/components/today/TaskDetailModal'
import FocusModeOverlay from '@/components/today/FocusModeOverlay'
import FocusQueueOverlay from '@/components/today/FocusQueueOverlay'
import NewTaskModal from '@/components/today/NewTaskModal'
import DatePickerButton from '@/components/today/DatePickerButton'
import TodayColumn from '@/components/today/TodayColumn'
import TimeBoxing from '@/components/today/TimeBoxing'
import TimelineGrid from '@/components/today/TimelineGrid'
import MobileTaskDrawer from '@/components/today/MobileTaskDrawer'
import PageHeader from '@/components/PageHeader'
import PillToggle from '@/components/PillToggle'
import useTasksForWeek from '@/hooks/useTasksForWeek'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { TaskActionsProvider } from '@/tasks/taskActions'
import type { TaskResponseDTO } from '@/types'

type ViewMode = 'week' | 'today'

function toDateKey(date: Date) {
  return format(date, 'yyyy-MM-dd')
}

export default function PlannerPage() {
  const { getToken } = useAuth()
  const [viewMode, setViewMode] = useState<ViewMode>('week')
  const weekRef = useRef<HTMLDivElement>(null)
  const [weekAnchor, setWeekAnchor] = useState(() => new Date())
  const weekStart = useMemo(() => startOfWeek(weekAnchor, { weekStartsOn: 1 }), [weekAnchor])
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart])
  const startDateKey = toDateKey(weekDays[0])
  const endDateKey = toDateKey(weekDays[6])

  const { tasks, isLoading, findTask, ...changes } = useTasksForWeek(startDateKey, endDateKey, getToken)

  const columns = useMemo(() => {
    const grouped = new Map<string, TaskResponseDTO[]>()
    for (const day of weekDays) grouped.set(toDateKey(day), [])
    for (const task of tasks) {
      grouped.get(task.scheduledDate)?.push(task)
    }
    for (const list of grouped.values()) list.sort((a, b) => a.sortOrder - b.sortOrder)
    return grouped
  }, [tasks, weekDays])

  const [activeTask, setActiveTask] = useState<TaskResponseDTO | null>(null)
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null)
  const selectedTask = findTask(selectedTaskId)
  const [addTaskDateKey, setAddTaskDateKey] = useState<string | null>(null)
  const [focusTaskId, setFocusTaskId] = useState<number | null>(null)
  const focusTask = findTask(focusTaskId)
  const [focusQueueOpen, setFocusQueueOpen] = useState(false)
  const [focusQueueTaskId, setFocusQueueTaskId] = useState<number | null>(null)
  const [mobileQueueOpen, setMobileQueueOpen] = useState(false)
  // Below md there isn't room for the queue and the timeline grid side by side, so the queue
  // becomes a slide-out drawer over the grid instead (see the Today view render below).
  const isDesktop = useMediaQuery('(min-width: 768px)')

  const todayDateKey = toDateKey(new Date())
  const weekHasToday = weekDays.some((day) => isToday(day))
  const todayTasks = columns.get(todayDateKey) ?? []
  const hasOpenTasks = todayTasks.some((task) => !task.completed)

  // Narrow screens stack the days, so without this today could be several screens down.
  useEffect(() => {
    const week = weekRef.current
    const today = week?.querySelector<HTMLElement>('[aria-current="date"]')
    if (week && today) week.scrollTop = today.offsetTop
  }, [viewMode, startDateKey, isLoading])

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  // Today view only ever shows the real current day, so switching into it also jumps the week
  // navigator to the current week - otherwise today's tasks might not be in the loaded range.
  const handleSelectView = (mode: ViewMode) => {
    setViewMode(mode)
    if (mode === 'today') setWeekAnchor(new Date())
  }

  // Whatever opens over the page also puts away the mobile queue drawer.
  const openDetail = (task: TaskResponseDTO) => {
    setMobileQueueOpen(false)
    setSelectedTaskId(task.id)
  }

  const requestAddTask = (dateKey: string) => {
    setMobileQueueOpen(false)
    setAddTaskDateKey(dateKey)
  }

  // A single Focus entry point for the whole app: today's tasks open Focus mode
  // (queue, timer, subtasks and notes), landing directly on the task that was clicked. Other days
  // don't have a "today's queue" to show, so they fall back to the older single-task focus overlay.
  const openFocus = (task: TaskResponseDTO) => {
    setMobileQueueOpen(false)
    setSelectedTaskId(null)
    if (task.scheduledDate === todayDateKey) {
      setFocusQueueTaskId(task.id)
      setFocusQueueOpen(true)
    } else {
      setFocusTaskId(task.id)
    }
  }

  const handleDragStart = (event: DragStartEvent) => {
    const taskId = Number(event.active.id)
    setActiveTask(tasks.find((task) => task.id === taskId) ?? null)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveTask(null)
    const { active, over } = event
    if (!over) return

    const taskId = Number(active.id)
    if (Number.isNaN(taskId)) return

    const overData = over.data.current as { dateKey?: string } | undefined
    const destDateKey = overData?.dateKey ?? String(over.id)
    if (!columns.has(destDateKey)) return

    const destColumn = columns.get(destDateKey) ?? []
    const overTaskIndex = destColumn.findIndex((task) => String(task.id) === String(over.id))
    const destIndex = overTaskIndex === -1 ? destColumn.length : overTaskIndex

    changes.moveTask(taskId, destDateKey, destIndex)
  }

  const todayQueue = (
    <TodayColumn
      date={new Date()}
      tasks={todayTasks}
      isLoading={isLoading}
      onRequestAddTask={() => requestAddTask(todayDateKey)}
    />
  )

  return (
    <TaskActionsProvider value={{ ...changes, openDetail, openFocus }}>
      <main className="flex h-[calc(100vh-4rem)] flex-col">
        <PageHeader title="Planner">
          <div className="flex items-center gap-1 sm:gap-2">
            <PillToggle
              label="View"
              options={[
                { label: 'Week', value: 'week' },
                { label: 'Today', value: 'today' },
              ]}
              value={viewMode}
              onChange={handleSelectView}
            />
            {viewMode === 'week' ? (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setWeekAnchor((d) => subWeeks(d, 1))}
                  aria-label="Previous week"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
                  {`${format(weekDays[0], isSameMonth(weekDays[0], weekDays[6]) ? 'd' : 'd MMM')} – ${format(weekDays[6], 'd MMM yyyy')}`}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setWeekAnchor((d) => addWeeks(d, 1))}
                  aria-label="Next week"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <DatePickerButton
                  value={toDateKey(weekAnchor)}
                  onChange={(dateKey) => setWeekAnchor(parseISO(dateKey))}
                  showLabel={false}
                  ariaLabel="Jump to date"
                  className="ml-1"
                />
              </>
            ) : (
              // Nothing to page through here: Today is always today.
              <Button asChild variant="ghost" size="icon" className="h-7 w-7">
                <Link href="/timer/history" aria-label="Where today's time went" title="Where today's time went">
                  <History className="h-4 w-4" />
                </Link>
              </Button>
            )}
            {!isDesktop && viewMode === 'today' && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1.5 px-2.5 text-xs"
                onClick={() => setMobileQueueOpen(true)}
              >
                <ListChecks className="h-3.5 w-3.5" />
                Tasks
              </Button>
            )}
            {weekHasToday && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1.5 px-2 sm:ml-1 sm:px-2.5 text-xs text-primary hover:text-primary"
                onClick={() => {
                  setFocusQueueTaskId(null)
                  setFocusQueueOpen(true)
                }}
                disabled={!hasOpenTasks}
                aria-label="Focus mode"
                title="Focus mode"
              >
                <Timer className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                <span className="hidden sm:inline">Focus mode</span>
              </Button>
            )}
          </div>
        </PageHeader>

        {viewMode === 'week' ? (
          <div className="flex min-h-0 flex-1 px-3 md:px-4">
            <div className="min-w-0 flex-1">
              <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
                <div
                  ref={weekRef}
                  // On wide screens today gets the most room.
                  style={{ '--days': weekDays.map((day) => `minmax(0,${isToday(day) ? 1.8 : 1}fr)`).join(' ') } as CSSProperties}
                  className="relative grid h-full grid-cols-1 gap-3 overflow-auto py-3 sm:grid-cols-2 lg:grid-cols-(--days) lg:gap-4"
                >
                  {weekDays.map((day) => {
                    const dateKey = toDateKey(day)
                    return (
                      <DayColumn
                        key={dateKey}
                        dateKey={dateKey}
                        date={day}
                        tasks={columns.get(dateKey) ?? []}
                        isLoading={isLoading}
                        onRequestAddTask={requestAddTask}
                      />
                    )
                  })}
                </div>

                <DragOverlay>
                  {activeTask && (
                    <div className="rounded-md bg-card shadow-lg">
                      <TaskCard task={activeTask} />
                    </div>
                  )}
                </DragOverlay>
              </DndContext>
            </div>
          </div>
        ) : (
          // Sunsama-style daily view: a single-day task column, hourly time-blocking grid next to
          // it. Dragging a task from the queue (or an already-placed block) onto the grid time-
          // boxes it. Below md there's no room for both side by side, so the queue becomes a
          // slide-out drawer over the grid instead (see isDesktop above).
          <div className="flex min-h-0 flex-1 gap-4 px-3 py-3 md:px-4">
            <TimeBoxing
              date={new Date()}
              tasks={todayTasks}
              // On mobile the drawer covers the grid.
              onPickUp={() => setMobileQueueOpen(false)}
            >
              {isDesktop && <div className="w-full max-w-sm shrink-0">{todayQueue}</div>}
              <TimelineGrid date={new Date()} tasks={todayTasks} />

              {!isDesktop && (
                <MobileTaskDrawer open={mobileQueueOpen} onOpenChange={setMobileQueueOpen}>
                  {todayQueue}
                </MobileTaskDrawer>
              )}
            </TimeBoxing>
          </div>
        )}

        <TaskDetailModal
          task={selectedTask}
          open={selectedTaskId !== null}
          onOpenChange={(open) => {
            if (!open) setSelectedTaskId(null)
          }}
        />

        <NewTaskModal
          dateKey={addTaskDateKey}
          onOpenChange={(open) => {
            if (!open) setAddTaskDateKey(null)
          }}
        />

        <FocusModeOverlay
          task={focusTask}
          onOpenChange={(open) => {
            if (!open) setFocusTaskId(null)
          }}
        />

        <FocusQueueOverlay
          open={focusQueueOpen}
          tasks={todayTasks}
          initialTaskId={focusQueueTaskId}
          onOpenChange={setFocusQueueOpen}
        />
      </main>
    </TaskActionsProvider>
  )
}
