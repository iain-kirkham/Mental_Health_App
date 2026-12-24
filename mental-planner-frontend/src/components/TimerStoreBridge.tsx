'use client'

import { useEffect } from 'react'
import { useAuth } from '@clerk/nextjs'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getTaskById, logTimeEntry, updateActualMinutes } from '@/lib/tasks-api'
import { toFriendlyMessage } from '@/lib/connectivity'
import { timer } from '@/timer/timer'
import type { TaskResponseDTO } from '@/types'

/**
 * Mounted once at the app root: connects the timer to the backend, so a Run is recorded whichever
 * page is open, and shows what was recorded in any cached Task data.
 */
export function TimerStoreBridge() {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()

  useEffect(() => {
    timer.connect({
      getActualMinutes: async (taskId) => (await getTaskById(taskId, getToken)).actualMinutes,
      setActualMinutes: async (taskId, actualMinutes) => {
        // The dedicated endpoint, not a full task PUT, so this can't clobber other fields.
        const saved = await updateActualMinutes(taskId, actualMinutes, getToken)
        // Only the total is patched, for the same reason: other fields may have unsaved edits.
        queryClient.setQueriesData<TaskResponseDTO[]>({ queryKey: ['tasks'] }, (tasks) =>
          tasks?.map((task) => (task.id === taskId ? { ...task, actualMinutes: saved.actualMinutes } : task))
        )
        // A Task edit finishing around now may have fetched the old total. While one is still in
        // flight, leave refetching to it, so its optimistic update isn't overwritten.
        if (queryClient.isMutating() === 0) void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      },
      logEntry: async (entry) => {
        const created = await logTimeEntry({ ...entry, notes: null, score: null, energyRating: null }, getToken)
        void queryClient.invalidateQueries({ queryKey: ['task-time-entries', entry.taskId] })
        return created.id
      },
      reportError: (error, fallbackMessage) => toast.error(toFriendlyMessage(error, fallbackMessage)),
    })
  }, [getToken, queryClient])

  useEffect(() => {
    void timer.restore()
  }, [])

  return null
}
