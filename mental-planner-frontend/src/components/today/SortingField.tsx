'use client'

import { format } from 'date-fns'
import { AlarmClock, Star, type LucideIcon } from 'lucide-react'
import { useImportantCategories, useSetCategoryImportant } from '@/hooks/useImportantCategories'
import { normalizeCategoryKey } from '@/lib/channel-color'
import { flipAnswer, sortTask, type Answer, type Sortable } from '@/lib/task-sorting'
import { cn } from '@/lib/utils'
import type { TaskRequestDTO } from '@/types'

const CHIP =
  'flex h-7 max-w-full items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
const OFF = 'border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground'

function AnswerChip({ label, icon: Icon, answer, on, onClick }: {
  label: string
  icon: LucideIcon
  answer: Answer
  /** How it looks when the answer is yes. */
  on: string
  onClick: () => void
}) {
  return (
    <button type="button" aria-pressed={answer.value} onClick={onClick} className={cn(CHIP, answer.value ? on : OFF)}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate">
        {label}
        {answer.reason && <span className="font-normal">: {answer.reason}</span>}
      </span>
    </button>
  )
}

/** Whether a Task is important and urgent, with the reason for each. Clicking one overrules it. */
export default function SortingField({
  task,
  onChange,
}: {
  task: Sortable
  onChange: (changes: Partial<Pick<TaskRequestDTO, 'important' | 'urgent'>>) => void
}) {
  const importantCategories = useImportantCategories()
  const setCategoryImportant = useSetCategoryImportant()
  const today = format(new Date(), 'yyyy-MM-dd')
  const { important, urgent } = sortTask(task, importantCategories, today)
  const category = task.category?.trim()
  const categoryImportant = !!category && importantCategories.includes(normalizeCategoryKey(category))

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <AnswerChip
        label="Important"
        icon={Star}
        answer={important}
        on="border-chart-4/40 bg-chart-4/15 text-foreground"
        onClick={() => onChange(flipAnswer('important', task, importantCategories, today))}
      />
      <AnswerChip
        label="Urgent"
        icon={AlarmClock}
        answer={urgent}
        on="border-destructive/40 bg-destructive/15 text-foreground"
        onClick={() => onChange(flipAnswer('urgent', task, importantCategories, today))}
      />
      {category && (important.value || categoryImportant) && (
        <button
          type="button"
          aria-pressed={categoryImportant}
          onClick={() => setCategoryImportant(category, !categoryImportant)}
          className={cn(CHIP, categoryImportant ? 'border-transparent bg-muted text-foreground' : OFF)}
        >
          <span className="truncate">#{category} is always important</span>
        </button>
      )}
    </div>
  )
}
