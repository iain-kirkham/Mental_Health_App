import { request, requestList, type GetToken } from '@/lib/backend'

const IMPORTANT_CATEGORIES = '/api/important-categories'

/** The names (normalized) of the categories whose Tasks always count as important. */
export const getImportantCategories = (getToken: GetToken) =>
  requestList<string>(IMPORTANT_CATEGORIES, getToken, 'Failed to load important categories')

/** Marks one category as important or not. Resolves to all of the important ones. */
export const setCategoryImportant = (category: string, important: boolean, getToken: GetToken) =>
  request<string[]>(IMPORTANT_CATEGORIES, getToken, {
    method: 'PUT',
    body: { category, important },
    failure: 'Failed to save important category',
  })
