'use client'

import { useEffect } from 'react'
import { useAuth } from '@clerk/nextjs'
import { onlineManager, useQueryClient } from '@tanstack/react-query'
import { moodJournal } from '@/mood/moodJournal'

/** Mounted once at the app root, so waiting mood entries are saved whichever page is open. */
export function MoodStoreBridge() {
  const { getToken, userId } = useAuth()
  const queryClient = useQueryClient()

  useEffect(() => moodJournal.connect(userId, queryClient, getToken), [getToken, userId, queryClient])

  useEffect(() => moodJournal.restore(), [])

  useEffect(
    () =>
      onlineManager.subscribe((online) => {
        if (online) moodJournal.retry()
      }),
    []
  )

  return null
}
