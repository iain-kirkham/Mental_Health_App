'use client'

import { useMemo, useState } from 'react'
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
import { addDays, addWeeks, format, isToday, parseISO, startOfWeek, subWeeks } from 'date-fns'
import { ChevronLeft, ChevronRight, ListChecks, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import DayColumn from '@/components/today/DayColumn'
import TaskCard from '@/components/today/TaskCard'
import TaskDetailModal from '@/components/today/TaskDetailModal'
import FocusModeOverlay from '@/components/today/FocusModeOverlay'
import ExecutionModeOverlay from '@/components/today/ExecutionModeOverlay'
import NewTaskModal from '@/components/today/NewTaskModal'
import DatePickerButton from '@/components/today/DatePickerButton'
import TodayColumn from '@/components/today/TodayColumn'
import TimeBoxing from '@/components/today/TimeBoxing'
import TimelineGrid from '@/components/today/TimelineGrid'
import MobileTaskDrawer from '@/components/today/MobileTaskDrawer'
import PageHeader from '@/components/PageHeader'
import { cn } from '@/lib/utils'
import { NOT_BOXED } from '@/lib/time-box'
import useTasksForWeek from '@/hooks/useTasksForWeek'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import type { TaskResponseDTO } from '@/types'

type ViewMode = 'week' | 'today'

function toDateKey(date: Date) {
  return format(date, 'yyyy-MM-dd')
}

export default function PlannerPage() {
  const { getToken } = useAuth()
  const [viewMode, setViewMode] = useState<ViewMode>('week')
  const [weekAnchor, setWeekAnchor] = useState(() => new Date())
  const weekStart = useMemo(() => startOfWeek(weekAnchor, { weekStartsOn: 1 }), [weekAnchor])
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart])
  const startDateKey = toDateKey(weekDays[0])
  const endDateKey = toDateKey(weekDays[6])

  const {
    tasks,
    isLoading,
    findTask,
    addTask,
    updateTask,
    correctActualMinutes,
    setTaskCompletion,
    removeTask,
    moveTask,
    addSubtask,
    updateSubtaskItem,
    removeSubtaskItem,
  } = useTasksForWeek(startDateKey, endDateKey, getToken)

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
  const [executionModeOpen, setExecutionModeOpen] = useState(false)
  const [executionInitialTaskId, setExecutionInitialTaskId] = useState<number | null>(null)
  const [mobileQueueOpen, setMobileQueueOpen] = useState(false)
  // Below md there isn't room for the queue and the timeline grid side by side, so the queue
  // becomes a slide-out drawer over the grid instead (see the Today view render below).
  const isDesktop = useMediaQuery('(min-width: 768px)')

  const todayDateKey = toDateKey(new Date())
  const weekHasToday = weekDays.some((day) => isToday(day))
  const todayTasks = columns.get(todayDateKey) ?? []
  const executionQueueOpen = todayTasks.some((task) => !task.completed)

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  // Today view only ever shows the real current day, so switching into it also jumps the week
  // navigator to the current week - otherwise today's tasks might not be in the loaded range.
  const handleSelectView = (mode: ViewMode) => {
    setViewMode(mode)
    if (mode === 'today') setWeekAnchor(new Date())
  }

  const handleToggleComplete = (id: number, completed: boolean) => {
    void setTaskCompletion(id, completed)
  }

  // A single Focus entry point for the whole app: today's tasks open the redesigned Execution
  // Mode overlay (queue + digital timer + subtasks/notes), landing directly on the task that was
  // clicked. Other days don't have a "today's queue" to show, so they fall back to the older
  // single-task focus overlay.
  const handleOpenFocus = (task: TaskResponseDTO) => {
    setSelectedTaskId(null)
    if (task.scheduledDate === todayDateKey) {
      setExecutionInitialTaskId(task.id)
      setExecutionModeOpen(true)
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

    void moveTask(taskId, destDateKey, destIndex)
  }

  return (
    <main className="flex h-[calc(100vh-4rem)] flex-col">
      <PageHeader title="Planner">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-full bg-muted/60 p-1" role="group" aria-label="View">
            <button
              type="button"
              onClick={() => handleSelectView('week')}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                viewMode === 'week' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Week
            </button>
            <button
              type="button"
              onClick={() => handleSelectView('today')}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                viewMode === 'today' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Today
            </button>
          </div>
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
                {`${format(weekDays[0], 'MMM d')} – ${format(weekDays[6], 'MMM d, yyyy')}`}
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
            // Today mode has nothing to page through - the week-nav controls would just sit
            // disabled, wasting space that's scarce on mobile - so only the date itself shows.
            <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
              {format(new Date(), 'EEEE, MMM d, yyyy')}
            </span>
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
              className="ml-1 h-7 gap-1.5 px-2.5 text-xs text-primary hover:text-primary"
              onClick={() => {
                setExecutionInitialTaskId(null)
                setExecutionModeOpen(true)
              }}
              disabled={!executionQueueOpen}
            >
              <Zap className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Execution Mode</span>
            </Button>
          )}
        </div>
      </PageHeader>

      {viewMode === 'week' ? (
        <div className="flex min-h-0 flex-1 gap-3 px-3 py-3 md:px-4">
          <div className="min-w-0 flex-1">
            <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
              <div className="grid h-full grid-cols-1 gap-3 overflow-x-auto sm:grid-cols-2 lg:grid-cols-7">
                {weekDays.map((day) => {
                  const dateKey = toDateKey(day)
                  return (
                    <DayColumn
                      key={dateKey}
                      dateKey={dateKey}
                      date={day}
                      tasks={columns.get(dateKey) ?? []}
                      isLoading={isLoading}
                      onRequestAddTask={setAddTaskDateKey}
                      onToggleComplete={handleToggleComplete}
                      onToggleSubtask={(taskId, subtaskId, completed) => void updateSubtaskItem(taskId, subtaskId, { completed })}
                      onAddSubtask={(taskId, title) => void addSubtask(taskId, title)}
                      onOpenDetail={(task) => setSelectedTaskId(task.id)}
                      onOpenFocus={handleOpenFocus}
                    />
                  )
                })}
              </div>

              <DragOverlay>
                {activeTask ? (
                  <TaskCard
                    task={activeTask}
                    onToggleComplete={() => {}}
                    onToggleSubtask={() => {}}
                    onAddSubtask={() => {}}
                    onOpenDetail={() => {}}
                    onOpenFocus={() => {}}
                    isOverlay
                  />
                ) : null}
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
            onChange={(taskId, changes) => void updateTask(taskId, changes)}
            // On mobile the drawer covers the grid.
            onPickUp={() => setMobileQueueOpen(false)}
          >
            {isDesktop && (
              <div className="w-full max-w-sm shrink-0 border-r border-border pr-4">
                <TodayColumn
                  date={new Date()}
                  tasks={todayTasks}
                  isLoading={isLoading}
                  onRequestAddTask={() => setAddTaskDateKey(todayDateKey)}
                  onToggleComplete={handleToggleComplete}
                  onToggleSubtask={(taskId, subtaskId, completed) => void updateSubtaskItem(taskId, subtaskId, { completed })}
                  onAddSubtask={(taskId, title) => void addSubtask(taskId, title)}
                  onOpenDetail={(task) => setSelectedTaskId(task.id)}
                  onOpenFocus={handleOpenFocus}
                />
              </div>
            )}
            <TimelineGrid
              date={new Date()}
              tasks={todayTasks}
              onOpenDetail={(task) => setSelectedTaskId(task.id)}
              onUnschedule={(taskId) => void updateTask(taskId, NOT_BOXED)}
            />

            {!isDesktop && (
              <MobileTaskDrawer open={mobileQueueOpen} onOpenChange={setMobileQueueOpen}>
                <TodayColumn
                  date={new Date()}
                  tasks={todayTasks}
                  isLoading={isLoading}
                  onRequestAddTask={() => {
                    setMobileQueueOpen(false)
                    setAddTaskDateKey(todayDateKey)
                  }}
                  onToggleComplete={handleToggleComplete}
                  onToggleSubtask={(taskId, subtaskId, completed) => void updateSubtaskItem(taskId, subtaskId, { completed })}
                  onAddSubtask={(taskId, title) => void addSubtask(taskId, title)}
                  onOpenDetail={(task) => {
                    setMobileQueueOpen(false)
                    setSelectedTaskId(task.id)
                  }}
                  onOpenFocus={(task) => {
                    setMobileQueueOpen(false)
                    handleOpenFocus(task)
                  }}
                />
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
        onUpdate={(id, changes) => void updateTask(id, changes)}
        onCorrectActualMinutes={correctActualMinutes}
        onMoveDay={(id, destDateKey) => void moveTask(id, destDateKey, columns.get(destDateKey)?.length ?? 0)}
        onDelete={(id) => {
          void removeTask(id)
          setSelectedTaskId(null)
        }}
        onToggleComplete={handleToggleComplete}
        onAddSubtask={(taskId, title) => void addSubtask(taskId, title)}
        onToggleSubtask={(taskId, subtaskId, completed) => void updateSubtaskItem(taskId, subtaskId, { completed })}
        onDeleteSubtask={(taskId, subtaskId) => void removeSubtaskItem(taskId, subtaskId)}
        onUpdateSubtask={(taskId, subtaskId, changes) => void updateSubtaskItem(taskId, subtaskId, changes)}
        onOpenFocus={handleOpenFocus}
      />

      <NewTaskModal
        dateKey={addTaskDateKey}
        onOpenChange={(open) => {
          if (!open) setAddTaskDateKey(null)
        }}
        onCreate={(dateKey, title, details) => void addTask(dateKey, title, details)}
      />

      <FocusModeOverlay
        task={focusTask}
        onOpenChange={(open) => {
          if (!open) setFocusTaskId(null)
        }}
      />

      <ExecutionModeOverlay
        open={executionModeOpen}
        tasks={todayTasks}
        initialTaskId={executionInitialTaskId}
        onOpenChange={setExecutionModeOpen}
        onToggleComplete={handleToggleComplete}
        onToggleSubtask={(taskId, subtaskId, completed) => void updateSubtaskItem(taskId, subtaskId, { completed })}
        onAddSubtask={(taskId, title) => void addSubtask(taskId, title)}
        onUpdateNotes={(taskId, notes) => void updateTask(taskId, { description: notes })}
      />
    </main>
  )
}
