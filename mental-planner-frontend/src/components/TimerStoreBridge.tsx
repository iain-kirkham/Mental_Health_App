'use client'

import { useEffect } from 'react'
import { useAuth } from '@clerk/nextjs'
import { onlineManager, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getTaskById, HttpError, updateActualMinutes } from '@/lib/tasks-api'
import { TaskGoneError } from '@/timer/runSaves'
import { timer } from '@/timer/timer'
import { changeQueue } from '@/tasks/changeQueue'
import { taskCache } from '@/tasks/taskCache'
import { timeEntryStore } from '@/timeEntries/timeEntries'

/** The id the backend knows this Task by. Throws if it hasn't been added yet. */
function savedTaskId(id: number): number {
  const saved = changeQueue.resolve(id)
  if (!changeQueue.isTemporary(saved)) return saved
  if (changeQueue.isWaiting(saved)) throw new Error('This Task is still being added.')
  throw new TaskGoneError()
}

async function orTaskGone<T>(request: Promise<T>): Promise<T> {
  try {
    return await request
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) throw new TaskGoneError(error.message)
    throw error
  }
}

/**
 * Mounted once at the app root: connects the timer to the backend, so a Run is recorded whichever
 * page is open, and shows what was recorded in any cached Task data.
 */
export function TimerStoreBridge() {
  const { getToken, userId } = useAuth()
  const queryClient = useQueryClient()

  useEffect(() => {
    const tasks = taskCache(queryClient)
    const entries = timeEntryStore(queryClient, getToken)

    timer.connect({
      userId: userId ?? null,
      getActualMinutes: async (taskId) =>
        (await orTaskGone(getTaskById(savedTaskId(taskId), getToken))).actualMinutes,
      setActualMinutes: async (id, actualMinutes) => {
        const taskId = savedTaskId(id)
        // The dedicated endpoint, not a full task PUT, so this can't clobber other fields.
        const saved = await orTaskGone(updateActualMinutes(taskId, actualMinutes, getToken))
        tasks.recordActualMinutes(taskId, saved.actualMinutes)
        // A reload already under way may have read the old total.
        void tasks.refresh()
      },
      logEntry: (run) =>
        orTaskGone(entries.logRun({ ...run, taskId: run.taskId === null ? null : savedTaskId(run.taskId) })),
      findEntry: entries.findRun,
      saveDelayed: () =>
        toast.warning("Your tracked time isn't saved yet", {
          description: "It's kept in this browser and will be saved once you're online and signed in.",
        }),
      savedElsewhere: () => {
        void tasks.refresh()
        void entries.refresh()
      },
    })
  }, [getToken, userId, queryClient])

  useEffect(() => timer.restore(), [])

  useEffect(
    () =>
      onlineManager.subscribe((online) => {
        if (online) timer.retrySaves()
      }),
    []
  )

  return null
}
