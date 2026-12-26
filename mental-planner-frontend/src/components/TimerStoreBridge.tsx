'use client'

import { useEffect } from 'react'
import { useAuth } from '@clerk/nextjs'
import { onlineManager, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { isGone } from '@/lib/backend'
import { getTaskById, updateActualMinutes } from '@/lib/tasks-api'
import { getCurrentRun, saveRun } from '@/lib/runs-api'
import { TaskGoneError } from '@/timer/oldSaves'
import { timer } from '@/timer/timer'
import { changeQueue } from '@/tasks/changeQueue'
import { taskCache } from '@/tasks/taskCache'
import { timeEntryStore } from '@/timeEntries/timeEntries'

/** How often to check for changes made on other devices, while the page is visible. */
const CHECK_EVERY = 30_000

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
    if (isGone(error)) throw new TaskGoneError()
    throw error
  }
}

/**
 * Mounted once at the app root: connects the timer to the backend, so a Run is recorded whichever
 * page is open and followed on every device, and shows what was recorded in any cached Task data.
 */
export function TimerStoreBridge() {
  const { getToken, userId } = useAuth()
  const queryClient = useQueryClient()

  useEffect(() => {
    const tasks = taskCache(queryClient)
    const entries = timeEntryStore(queryClient, getToken)

    timer.connect({
      userId: userId ?? null,
      saveRun: async (run) => {
        let taskId = run.taskId
        try {
          taskId = taskId === null ? null : savedTaskId(taskId)
        } catch (error) {
          if (!(error instanceof TaskGoneError)) throw error
          taskId = null
        }
        const saved = await saveRun({ ...run, taskId }, getToken)
        if (saved.countedMinutes > run.alreadyCounted) {
          // Show the new total before the timer stops showing this time as its own.
          const task = saved.taskId === null ? null : await getTaskById(saved.taskId, getToken).catch(() => null)
          if (task) tasks.recordActualMinutes(task.id, task.actualMinutes)
          // A reload already under way may have read the old total.
          void tasks.refresh()
        }
        if (saved.endedAt) void entries.refresh()
        return saved
      },
      getCurrentRun: () => getCurrentRun(getToken),
      old: {
        getActualMinutes: async (taskId) =>
          (await orTaskGone(getTaskById(savedTaskId(taskId), getToken))).actualMinutes,
        setActualMinutes: async (id, actualMinutes) => {
          await orTaskGone(updateActualMinutes(savedTaskId(id), actualMinutes, getToken))
          void tasks.refresh()
        },
        logEntry: (run) =>
          orTaskGone(entries.logRun({ ...run, taskId: run.taskId === null ? null : savedTaskId(run.taskId) })),
        findEntry: entries.findRun,
      },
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

  useEffect(() => {
    const checkIfVisible = () => {
      if (!document.hidden) timer.sync()
    }
    const stopWatchingConnection = onlineManager.subscribe((online) => {
      if (online) timer.sync()
    })
    const interval = setInterval(checkIfVisible, CHECK_EVERY)
    document.addEventListener('visibilitychange', checkIfVisible)
    return () => {
      stopWatchingConnection()
      clearInterval(interval)
      document.removeEventListener('visibilitychange', checkIfVisible)
    }
  }, [])

  return null
}
