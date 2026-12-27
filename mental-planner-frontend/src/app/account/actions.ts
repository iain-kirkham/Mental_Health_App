'use server'

import { auth, clerkClient } from '@clerk/nextjs/server'

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

/**
 * Permanently deletes the signed-in user's data, then their Clerk account. In that order, so a
 * failure never leaves data behind that nobody can sign in to delete. Trying again is safe.
 *
 * Resolves to whether it all worked.
 */
export async function deleteAccount(): Promise<boolean> {
  const { userId, getToken } = await auth()
  if (!userId) return false
  try {
    const response = await fetch(`${BACKEND}/api/account`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${await getToken()}` },
      cache: 'no-store',
    })
    if (!response.ok) throw new Error(`The backend replied ${response.status}`)
    await (await clerkClient()).users.deleteUser(userId)
    return true
  } catch (error) {
    console.error('Deleting an account failed:', error instanceof Error ? error.message : 'unknown error')
    return false
  }
}
