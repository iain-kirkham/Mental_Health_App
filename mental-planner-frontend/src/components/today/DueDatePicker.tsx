'use client'

import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Flag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { describeDueDate } from '@/lib/task-sorting'

interface DueDatePickerProps {
  value: string | null
  onChange: (dueDate: string | null) => void
}

/** The day a Task has to be finished by, which is optional, unlike the day it is planned for. */
export default function DueDatePicker({ value, onChange }: DueDatePickerProps) {
  const [open, setOpen] = useState(false)
  const choose = (dueDate: string | null) => {
    onChange(dueDate)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 px-2 text-xs font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground"
        >
          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
          {value ? describeDueDate(value, format(new Date(), 'yyyy-MM-dd')) : 'Add due date'}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={value ? parseISO(value) : undefined}
          defaultMonth={value ? parseISO(value) : undefined}
          onSelect={(date) => date && choose(format(date, 'yyyy-MM-dd'))}
        />
        {value && (
          <Button type="button" variant="ghost" size="sm" className="mx-3 mb-3 text-xs" onClick={() => choose(null)}>
            Remove due date
          </Button>
        )}
      </PopoverContent>
    </Popover>
  )
}
