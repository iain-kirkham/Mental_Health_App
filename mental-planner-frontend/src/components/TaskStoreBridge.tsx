'use client'

import { useEffect } from 'react'
import { useAuth } from '@clerk/nextjs'
import { onlineManager, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { toFriendlyMessage } from '@/lib/connectivity'
import { changeQueue } from '@/tasks/changeQueue'
import { NeverAddedError, taskCache } from '@/tasks/taskCache'
import type { TaskChange } from '@/tasks/taskChanges'
import { timer } from '@/timer/timer'

const REFUSED_MESSAGES: Record<TaskChange['type'], string> = {
  addTask: 'Unable to add task.',
  editTask: 'Unable to update task.',
  correctActualMinutes: 'Unable to save tracked time.',
  setCompletion: 'Unable to update task.',
  moveTask: 'Unable to move task.',
  archiveTask: 'Unable to archive task.',
  deleteTask: 'Unable to delete task.',
  addSubtask: 'Unable to add subtask.',
  editSubtask: 'Unable to update subtask.',
  deleteSubtask: 'Unable to delete subtask.',
}

/**
 * Mounted once at the app root: connects the queue of Task changes to the backend, so they are
 * saved whichever page is open, and tells the timer what happened to the Tasks it may be timing.
 */
export function TaskStoreBridge() {
  const { getToken, userId } = useAuth()
  const queryClient = useQueryClient()

  useEffect(() => {
    const cache = taskCache(queryClient)

    changeQueue.connect({
      userId: userId ?? null,
      save: async (change, retry) => {
        try {
          await cache.save(change, retry, getToken)
        } finally {
          void cache.refresh()
        }
        if (change.type === 'addTask') timer.taskSaved(change.tempId, changeQueue.resolve(change.tempId))
        // Only once it has really gone: a failed delete should leave the Task's Run alone.
        if (change.type === 'deleteTask') timer.taskDeleted(changeQueue.resolve(change.id), change.deletedAt)
      },
      refused: (change, error) => {
        if (change.type === 'addTask') timer.taskDeleted(change.tempId, Date.now())
        // The user has already been told that what this change was to couldn't be added.
        if (error instanceof NeverAddedError) return
        toast.error(toFriendlyMessage(error, REFUSED_MESSAGES[change.type]))
      },
      reload: cache.refresh,
    })
  }, [getToken, userId, queryClient])

  useEffect(() => changeQueue.restore(), [])

  useEffect(
    () =>
      onlineManager.subscribe((online) => {
        if (online) changeQueue.retry()
      }),
    []
  )

  return null
}
