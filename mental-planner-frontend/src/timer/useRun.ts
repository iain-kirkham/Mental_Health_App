'use client'

import { useTimerState, type Run, type RunKind } from './timer'
import type { TaskResponseDTO } from '@/types'

export const FOCUS_PRESETS_MINUTES = [10, 25, 50]
const FALLBACK_FOCUS_MINUTES = 25

export interface RunView {
  kind: RunKind
  taskId: number | null
  /** Ticking right now, as opposed to paused. */
  running: boolean
  elapsedSeconds: number
  /** Focus sessions only; null for a Stopwatch run. */
  lengthSeconds: number | null
  secondsLeft: number | null
  /** Time not yet included in the Task's Actual minutes. Slightly negative after a save rounds up. */
  unsavedSeconds: number
}

function toView(run: Run | null, elapsedSeconds: number): RunView | null {
  if (!run) return null
  const lengthSeconds = run.lengthMinutes === null ? null : run.lengthMinutes * 60
  return {
    kind: run.kind,
    taskId: run.taskId,
    running: run.segmentStartedAt !== null,
    elapsedSeconds,
    lengthSeconds,
    secondsLeft: lengthSeconds === null ? null : Math.max(0, lengthSeconds - elapsedSeconds),
    unsavedSeconds: elapsedSeconds - run.savedMinutes * 60,
  }
}

/** The length a new Focus session gets unless the user picks one: the Task's own planned time. */
export function defaultFocusMinutes(task: Pick<TaskResponseDTO, 'plannedMinutes'> | null | undefined): number {
  return task?.plannedMinutes && task.plannedMinutes > 0 ? task.plannedMinutes : FALLBACK_FOCUS_MINUTES
}

/** The current Run, whatever it is timing. */
export function useRun(): RunView | null {
  const run = useTimerState((state) => state.run)
  const elapsedSeconds = useTimerState((state) => state.elapsedSeconds)
  return toView(run, elapsedSeconds)
}

/** The current Run if it is timing this Task. Only re-renders every second for that Task. */
export function useTaskRun(task: TaskResponseDTO | null) {
  const taskId = task?.id
  const isHere = (run: Run | null) => run !== null && taskId !== undefined && run.taskId === taskId
  const run = useTimerState((state) => (isHere(state.run) ? state.run : null))
  const elapsedSeconds = useTimerState((state) => (isHere(state.run) ? state.elapsedSeconds : 0))
  const view = toView(run, elapsedSeconds)
  const stopwatch = view?.kind === 'stopwatch' ? view : null

  return {
    focus: view?.kind === 'focus' ? view : null,
    stopwatch,
    /** The Task's Actual time including a ticking Stopwatch run; null when there isn't one. */
    liveActualSeconds: task && stopwatch?.running ? task.actualMinutes * 60 + stopwatch.unsavedSeconds : null,
    defaultMinutes: defaultFocusMinutes(task),
  }
}
