import React from 'react'
import DemoNotice from '@/components/demo/DemoNotice'
import OfflineIndicator from '@/components/OfflineIndicator'

type Props = {
  /** Short page title, rendered as the page's h1. */
  title: React.ReactNode
  /** Optional trailing controls (links, buttons) aligned to the right. */
  children?: React.ReactNode
}

/**
 * The thin bar that sits directly under the navbar on every page. Keeping it in
 * one place means header height, border, and heading typography stay in step
 * across the app.
 */
export default function PageHeader({ title, children }: Props) {
  return (
    <>
      <DemoNotice />
      <div className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-2 md:px-6">
        <h1 className="text-base font-semibold sm:text-lg tracking-tight text-foreground">{title}</h1>
        <div className="flex items-center gap-1 sm:gap-3">
          <OfflineIndicator />
          {children}
        </div>
      </div>
    </>
  )
}
