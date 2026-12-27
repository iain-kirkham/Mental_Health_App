import type { Metadata } from 'next'
import AccountPage from '@/components/account/AccountPage'

export const metadata: Metadata = { title: 'Your account - ADHD Focus Companion' }

/** Deleting an account may first have to wake the backend. */
export const maxDuration = 60

export default function Page() {
  return <AccountPage />
}
