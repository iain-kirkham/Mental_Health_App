'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useClerk, useUser } from '@clerk/nextjs'
import { useQueryClient } from '@tanstack/react-query'
import { deleteAccount } from '@/app/account/actions'
import PageHeader from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { forgetUser } from '@/lib/forgetUser'

const CONFIRMATION = 'delete'
const HEADING = 'text-lg font-semibold tracking-tight text-foreground'

export default function AccountPage() {
  const { isLoaded, user } = useUser()

  return (
    <main>
      <PageHeader title="Your account" />
      <div className="mx-auto w-full max-w-3xl px-3 py-6 md:px-4 sm:py-8">
        {!isLoaded ? null : user ? (
          <div className="divide-y divide-border rounded-lg bg-card shadow-md">
            <section aria-labelledby="signed-in-as" className="space-y-1 p-5 sm:p-8">
              <h2 id="signed-in-as" className={HEADING}>Signed in as</h2>
              <p className="break-words text-base text-foreground">
                {user.publicMetadata.demo ? 'A temporary demo account' : user.primaryEmailAddress?.emailAddress}
              </p>
            </section>
            <section aria-labelledby="your-data" className="space-y-1 p-5 sm:p-8">
              <h2 id="your-data" className={HEADING}>Your data</h2>
              <p className="text-base text-foreground">
                See what is stored about you, and why, in the{' '}
                <Link href="/privacy" className="text-primary underline underline-offset-4">privacy policy</Link>.
              </p>
            </section>
            <DeleteAccount />
          </div>
        ) : (
          <p className="text-base text-foreground">Sign in to see your account.</p>
        )}
      </div>
    </main>
  )
}

function DeleteAccount() {
  const { signOut } = useClerk()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [status, setStatus] = useState<'idle' | 'deleting' | 'failed'>('idle')
  const deleting = status === 'deleting'

  const confirm = async () => {
    setStatus('deleting')
    const deleted = await deleteAccount().catch(() => false)
    if (!deleted) {
      setStatus('failed')
      return
    }
    forgetUser(queryClient)
    // The account is gone, so Clerk may have no session left to end.
    await signOut(() => {}).catch(() => {})
    router.push('/')
  }

  return (
    <section aria-labelledby="delete-account" className="space-y-4 p-5 sm:p-8">
      <div className="space-y-1">
        <h2 id="delete-account" className={HEADING}>Delete your account</h2>
        <p className="text-base text-foreground">
          This permanently deletes your tasks, focus and time history and sign-in. It can&apos;t be undone.
        </p>
      </div>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (deleting) return
          setOpen(next)
          setTyped('')
          setStatus('idle')
        }}
      >
        <DialogTrigger asChild>
          <Button variant="outline" className="border-destructive/50 bg-transparent text-destructive hover:bg-destructive/10 hover:text-destructive">Delete account</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account and everything in it?</DialogTitle>
            <DialogDescription>
              Nothing can be recovered afterwards, including changes that aren&apos;t saved yet.
            </DialogDescription>
          </DialogHeader>
          <label className="text-sm text-foreground">
            <span className="mb-2 block">Type <strong>{CONFIRMATION}</strong> to confirm</span>
            <Input value={typed} onChange={(event) => setTyped(event.target.value)} disabled={deleting} autoComplete="off" />
          </label>
          {status === 'failed' && (
            <p role="alert" className="text-sm text-destructive">
              We couldn&apos;t finish deleting your account. Some of your data may already be gone. Please try again.
            </p>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={deleting}>Keep my account</Button>
            <Button variant="destructive" onClick={confirm} disabled={deleting || typed.trim().toLowerCase() !== CONFIRMATION}>
              {deleting ? 'Deleting…' : 'Delete everything'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
