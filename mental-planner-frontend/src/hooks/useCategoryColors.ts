'use client'

import { useAuth } from '@clerk/nextjs'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { GetToken } from '@/lib/backend'
import { readJson, removeItem } from '@/lib/browserStorage'
import { changeCategoryColors, getCategoryColors, type CategoryColors } from '@/lib/category-colors-api'
import { normalizeCategoryKey } from '@/lib/channel-color'
import { toFriendlyMessage } from '@/lib/connectivity'

/** Persisted with the Tasks (see QueryProvider), so it is wiped with them when signing out. */
export const CATEGORY_COLORS = 'category-colors'

/** Where the colors were kept before they were saved to the account. */
const OLD_STORAGE_KEY = 'category-colors-v1'

const NONE: CategoryColors = {}

/** The user's colors, after first moving any that only this browser has to their account. */
async function load(getToken: GetToken): Promise<CategoryColors> {
  const saved = await getCategoryColors(getToken)
  const old = readJson<CategoryColors>(OLD_STORAGE_KEY)
  const missing = Object.entries(old ?? {}).filter(([category]) => !(category in saved))
  const all = missing.length > 0 ? await changeCategoryColors(Object.fromEntries(missing), getToken) : saved
  removeItem(OLD_STORAGE_KEY)
  return all
}

/** The colors the user has chosen for their categories, on any device. */
export function useCategoryColors(): CategoryColors {
  const { getToken, userId } = useAuth()
  const { data } = useQuery({
    queryKey: [CATEGORY_COLORS, userId],
    queryFn: () => load(getToken),
    enabled: !!userId,
  })
  return data ?? NONE
}

/** Chooses a category's color, or with null goes back to the automatic one. */
export function useSetCategoryColor() {
  const { getToken, userId } = useAuth()
  const queryClient = useQueryClient()
  const queryKey = [CATEGORY_COLORS, userId]

  const show = (category: string, index: number | null | undefined) =>
    queryClient.setQueryData<CategoryColors>(queryKey, (colors = NONE) => {
      const next = { ...colors }
      if (index === null || index === undefined) delete next[category]
      else next[category] = index
      return next
    })

  const { mutate } = useMutation({
    mutationKey: [CATEGORY_COLORS],
    // One at a time, so the server ends up with the last color chosen.
    scope: { id: CATEGORY_COLORS },
    mutationFn: ({ category, index }: { category: string; index: number | null }) =>
      changeCategoryColors({ [category]: index }, getToken),
    onMutate: async ({ category, index }) => {
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData<CategoryColors>(queryKey)?.[category]
      show(category, index)
      return { previous }
    },
    onError: (error, { category }, context) => {
      show(category, context?.previous)
      toast.error(toFriendlyMessage(error, "We couldn't save that color."))
    },
    onSettled: () => {
      // Reloading before later choices are saved would briefly undo them.
      if (queryClient.isMutating({ mutationKey: [CATEGORY_COLORS] }) === 1) void queryClient.invalidateQueries({ queryKey })
    },
  })

  return (category: string, index: number | null) => {
    const key = normalizeCategoryKey(category)
    if (key) mutate({ category: key, index })
  }
}
