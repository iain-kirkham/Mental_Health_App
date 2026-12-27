'use client'

import { useAuth } from '@clerk/nextjs'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { normalizeCategoryKey } from '@/lib/channel-color'
import { toFriendlyMessage } from '@/lib/connectivity'
import { getImportantCategories, setCategoryImportant } from '@/lib/important-categories-api'

/** Persisted with the Tasks (see QueryProvider), so it is wiped with them when signing out. */
export const IMPORTANT_CATEGORIES = 'important-categories'

const NONE: string[] = []

/** The categories the user has marked as important, on any device. */
export function useImportantCategories(): string[] {
  const { getToken, userId } = useAuth()
  const { data } = useQuery({
    queryKey: [IMPORTANT_CATEGORIES, userId],
    queryFn: () => getImportantCategories(getToken),
    enabled: !!userId,
  })
  return data ?? NONE
}

/** Marks a category as important or not, for all of its Tasks. */
export function useSetCategoryImportant() {
  const { getToken, userId } = useAuth()
  const queryClient = useQueryClient()
  const queryKey = [IMPORTANT_CATEGORIES, userId]

  const show = (category: string, important: boolean) =>
    queryClient.setQueryData<string[]>(queryKey, (categories = NONE) => {
      const others = categories.filter((it) => it !== category)
      return important ? [...others, category] : others
    })

  const { mutate } = useMutation({
    mutationKey: [IMPORTANT_CATEGORIES],
    // One at a time, so the server ends up with the last choice made.
    scope: { id: IMPORTANT_CATEGORIES },
    mutationFn: ({ category, important }: { category: string; important: boolean }) =>
      setCategoryImportant(category, important, getToken),
    onMutate: async ({ category, important }) => {
      await queryClient.cancelQueries({ queryKey })
      show(category, important)
    },
    onError: (error, { category, important }) => {
      show(category, !important)
      toast.error(toFriendlyMessage(error, "We couldn't save that category."))
    },
    onSettled: () => {
      // Reloading before later choices are saved would briefly undo them.
      if (queryClient.isMutating({ mutationKey: [IMPORTANT_CATEGORIES] }) === 1) void queryClient.invalidateQueries({ queryKey })
    },
  })

  return (category: string, important: boolean) => {
    const key = normalizeCategoryKey(category)
    if (key) mutate({ category: key, important })
  }
}
