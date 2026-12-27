import { request, type GetToken } from '@/lib/backend'

/** Fills the user's account with sample data, unless they already have Tasks. */
export const addSampleData = (getToken: GetToken) =>
  request('/api/sample-data', getToken, {
    method: 'POST',
    body: { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    failure: 'Failed to add the sample data',
  })
