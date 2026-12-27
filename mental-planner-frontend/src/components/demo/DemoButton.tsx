'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useClerk, useUser } from '@clerk/nextjs'
import { createDemoAccount } from '@/app/demo/actions'
import { Button } from '@/components/ui/button'
import { addSampleData } from '@/lib/sample-data-api'

const BUSY = 'Lots of people are trying the demo right now. Please try again later.'
const FAILED = "The demo couldn't be opened. Please try again."

/** Signs a visitor in to a demo account of their own. Hidden from anyone with a real account. */
export default function DemoButton() {
  const clerk = useClerk()
  const { isLoaded, user } = useUser()
  const router = useRouter()
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (user && !user.publicMetadata.demo) return null

  const signIn = async (): Promise<string | null> => {
    const created = await createDemoAccount()
    if ('error' in created) return created.error === 'busy' ? BUSY : FAILED
    const signIn = await clerk.client!.signIn.create({ strategy: 'ticket', ticket: created.ticket })
    if (signIn.status !== 'complete') return FAILED
    await clerk.setActive({ session: signIn.createdSessionId })
    return null
  }

  const open = async () => {
    setOpening(true)
    setError(null)
    try {
      // Still signed in if only the sample data failed last time, so don't use up another account.
      const problem = user ? null : await signIn()
      if (problem) {
        setError(problem)
        setOpening(false)
        return
      }
      await addSampleData(async () => (await clerk.session?.getToken()) ?? null)
      router.push('/planner')
    } catch {
      setError(FAILED)
      setOpening(false)
    }
  }

  return (
    <div className="mt-6 space-y-2">
      <Button onClick={open} disabled={!isLoaded || opening}>
        {opening ? 'Setting up the demo…' : user ? 'Open the demo' : 'Try the demo'}
      </Button>
      <p className="text-sm text-muted-foreground" role={error || opening ? 'status' : undefined}>
        {error ?? (opening
          ? 'This can take up to half a minute if nobody has used the app for a while.'
          : 'No sign-up needed. You get your own copy with made-up tasks.')}
      </p>
    </div>
  )
}
