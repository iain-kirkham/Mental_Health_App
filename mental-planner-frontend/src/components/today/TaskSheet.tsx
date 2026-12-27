'use client'

import { useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { DialogContent } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useChannelColor } from '@/hooks/useChannelColor'
import { cn } from '@/lib/utils'

/** The window for one Task, tinted like its card. */
export function TaskSheet({ category, children }: { category: string | null; children: ReactNode }) {
  const color = useChannelColor(category)
  return (
    <DialogContent
      className={cn(
        'max-h-[90dvh] max-w-2xl gap-0 overflow-y-auto bg-card p-0',
        category && color.cardBorder
      )}
    >
      <div className={cn('min-w-0 p-5 sm:p-8', category && color.cardFill)}>{children}</div>
    </DialogContent>
  )
}

/** The Task's category, which turns into a text box when clicked. */
export function CategoryField({
  value,
  onChange,
  onCommit,
}: {
  value: string
  onChange: (value: string) => void
  onCommit?: () => void
}) {
  const [editing, setEditing] = useState(false)
  const color = useChannelColor(value)
  const commit = () => {
    setEditing(false)
    onCommit?.()
  }

  if (editing) {
    return (
      <Input
        autoFocus
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          commit()
        }}
        placeholder="Category"
        aria-label="Category"
        className="h-7 w-36 border-none bg-muted/50 px-2 text-xs shadow-none focus-visible:ring-1"
      />
    )
  }
  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className={cn(
        'max-w-48 truncate rounded-full px-2.5 py-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        value.trim() ? color.pill : 'bg-muted/60 text-muted-foreground hover:text-foreground'
      )}
    >
      {value.trim() ? `#${value.trim()}` : 'Add category'}
    </button>
  )
}

/** A frameless text box as tall as what is in it. */
export function GrowingTextarea({ className, ...props }: ComponentProps<'textarea'>) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const fit = () => {
      const element = ref.current
      if (!element) return
      element.style.height = 'auto'
      element.style.height = `${element.scrollHeight}px`
    }
    fit()
    window.addEventListener('resize', fit) // the text wraps differently, e.g. when a phone is turned
    return () => window.removeEventListener('resize', fit)
  }, [props.value])

  return (
    <textarea
      ref={ref}
      rows={1}
      className={cn(
        'block w-full resize-none overflow-hidden border-none bg-transparent p-0 text-foreground outline-none placeholder:text-muted-foreground',
        className
      )}
      {...props}
    />
  )
}

export const TITLE_TEXT = 'text-2xl font-semibold leading-tight tracking-tight sm:text-3xl'
