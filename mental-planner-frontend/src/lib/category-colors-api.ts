import { request, type GetToken } from '@/lib/backend'

const CATEGORY_COLORS = '/api/category-colors'

/** Category name (normalized) to palette index, for the categories whose color the user has chosen. */
export type CategoryColors = Record<string, number>

export const getCategoryColors = (getToken: GetToken) =>
  request<CategoryColors>(CATEGORY_COLORS, getToken, { failure: 'Failed to load category colors' })

/** Changes the categories given, or with null goes back to the automatic color. Resolves to them all. */
export const changeCategoryColors = (colors: Record<string, number | null>, getToken: GetToken) =>
  request<CategoryColors>(CATEGORY_COLORS, getToken, { method: 'PUT', body: { colors }, failure: 'Failed to save category color' })
