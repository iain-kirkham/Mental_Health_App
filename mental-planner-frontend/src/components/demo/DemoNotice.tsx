'use client'

import { useUser } from '@clerk/nextjs'

/** Reminds a demo visitor that their account is temporary. */
export default function DemoNotice() {
  const { user } = useUser()
  if (!user?.publicMetadata.demo) return null

  return (
    <p role="note" className="shrink-0 border-b border-border bg-primary/10 px-4 py-1.5 text-xs text-foreground md:px-6">
      <strong className="font-semibold">Demo:</strong> the tasks are made up, and this account is temporary. Please don&apos;t
      enter anything personal.
    </p>
  )
}
