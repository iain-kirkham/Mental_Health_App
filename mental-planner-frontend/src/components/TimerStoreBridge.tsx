'use client'

import { useEffect } from 'react'
import { useAuth } from '@clerk/nextjs'
import { onlineManager, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getTaskById, getTimeEntriesInRange, HttpError, logTimeEntry, updateActualMinutes } from '@/lib/tasks-api'
import { TaskGoneError } from '@/timer/runSaves'
import { timer } from '@/timer/timer'
import { taskCache } from '@/tasks/taskCache'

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

    timer.connect({
      userId: userId ?? null,
      getActualMinutes: async (taskId) => (await orTaskGone(getTaskById(taskId, getToken))).actualMinutes,
      setActualMinutes: async (taskId, actualMinutes) => {
        // The dedicated endpoint, not a full task PUT, so this can't clobber other fields.
        const saved = await orTaskGone(updateActualMinutes(taskId, actualMinutes, getToken))
        tasks.recordActualMinutes(taskId, saved.actualMinutes)
        // A reload already under way may have read the old total.
        tasks.refresh()
      },
      logEntry: async (entry) => {
        const created = await orTaskGone(
          logTimeEntry({ ...entry, notes: null, score: null, energyRating: null }, getToken)
        )
        void queryClient.invalidateQueries({ queryKey: ['task-time-entries', entry.taskId] })
        return created.id
      },
      findEntry: async (entry) => {
        const sameDay = await getTimeEntriesInRange(entry.entryDate, entry.entryDate, getToken)
        const match = sameDay.find(
          (other) =>
            other.source === entry.source &&
            other.startedAt !== null &&
            Date.parse(other.startedAt) === Date.parse(entry.startedAt)
        )
        return match?.id ?? null
      },
      saveDelayed: () =>
        toast.warning("Your tracked time isn't saved yet", {
          description: "It's kept in this browser and will be saved once you're online and signed in.",
        }),
      savedElsewhere: () => {
        tasks.refresh()
        void queryClient.invalidateQueries({ queryKey: ['task-time-entries'] })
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
