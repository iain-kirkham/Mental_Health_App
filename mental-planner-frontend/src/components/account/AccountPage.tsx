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

export default function AccountPage() {
  const { isLoaded, user } = useUser()

  return (
    <main>
      <PageHeader title="Your account" />
      <div className="max-w-xl space-y-8 px-4 py-6 md:px-6">
        {!isLoaded ? null : user ? (
          <>
            <p className="text-sm text-muted-foreground">
              Signed in as <span className="font-medium text-foreground">{user.primaryEmailAddress?.emailAddress}</span>
            </p>
            <p className="text-sm text-muted-foreground">
              See what is stored about you, and why, in the{' '}
              <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">privacy policy</Link>.
            </p>
            <DeleteAccount />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Sign in to see your account.</p>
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
    <section aria-labelledby="delete-account" className="space-y-3 rounded-md border border-destructive/40 p-4">
      <h2 id="delete-account" className="text-sm font-semibold text-foreground">Delete your account</h2>
      <p className="text-sm text-muted-foreground">
        This permanently deletes your tasks, focus and time history, moods and sign-in. It can&apos;t be undone.
      </p>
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
          <Button variant="destructive" size="sm">Delete account</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account and everything in it?</DialogTitle>
            <DialogDescription>
              Nothing can be recovered afterwards, including changes that aren&apos;t saved yet.
            </DialogDescription>
          </DialogHeader>
          <label className="space-y-2 text-sm text-foreground">
            <span>Type <strong>{CONFIRMATION}</strong> to confirm</span>
            <Input value={typed} onChange={(event) => setTyped(event.target.value)} disabled={deleting} autoComplete="off" />
          </label>
          {status === 'failed' && (
            <p role="alert" className="text-sm text-destructive">
              We couldn&apos;t finish deleting your account. Some of your data may already be gone. Please try again.
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={deleting}>Keep my account</Button>
            <Button variant="destructive" onClick={confirm} disabled={deleting || typed.trim().toLowerCase() !== CONFIRMATION}>
              {deleting ? 'Deleting…' : 'Delete everything'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
