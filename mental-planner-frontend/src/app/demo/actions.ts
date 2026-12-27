'use server'

import { randomUUID } from 'node:crypto'
import { clerkClient } from '@clerk/nextjs/server'
import { after } from 'next/server'

const EMAIL_PREFIX = 'demo-visitor-'
const LIFETIME_MS = 24 * 60 * 60 * 1000
/** Anyone can press the button, so there is a limit to how many accounts can pile up. */
const MOST_AT_ONCE = 50

export type DemoTicket = { ticket: string } | { error: 'busy' | 'failed' }

/**
 * Creates an account of the visitor's own, and a ticket that signs in to it once. An account each,
 * so that nobody sees what an earlier visitor wrote.
 */
export async function createDemoAccount(): Promise<DemoTicket> {
  try {
    const { users, signInTokens } = await clerkClient()
    after(deleteOldDemoAccounts)
    if ((await users.getCount({ query: EMAIL_PREFIX })) >= MOST_AT_ONCE) return { error: 'busy' }

    const user = await users.createUser({
      // example.com is reserved, so this can never be anybody's address.
      emailAddress: [`${EMAIL_PREFIX}${randomUUID()}@example.com`],
      firstName: 'Demo',
      lastName: 'Visitor',
      publicMetadata: { demo: true },
      skipPasswordRequirement: true,
    })
    const { token } = await signInTokens.createSignInToken({ userId: user.id, expiresInSeconds: 120 })
    return { ticket: token }
  } catch (error) {
    console.error('Creating a demo account failed:', error instanceof Error ? error.message : 'unknown error')
    return { error: 'failed' }
  }
}

/** Clerk then tells the backend, which deletes their data (see ClerkWebhookController). */
async function deleteOldDemoAccounts() {
  try {
    const { users } = await clerkClient()
    const { data } = await users.getUserList({ query: EMAIL_PREFIX, orderBy: '+created_at', limit: MOST_AT_ONCE })
    const old = data.filter(
      // The search also matches real people with a similar address. Only this server can set the metadata.
      (user) => user.publicMetadata.demo === true && user.createdAt < Date.now() - LIFETIME_MS
    )
    for (const user of old) await users.deleteUser(user.id)
  } catch (error) {
    console.error('Deleting old demo accounts failed:', error instanceof Error ? error.message : 'unknown error')
  }
}
