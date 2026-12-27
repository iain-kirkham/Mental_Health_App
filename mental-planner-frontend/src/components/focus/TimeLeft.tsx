import { formatMinutesLeft } from '@/lib/focus-format'
import { cn, formatClock } from '@/lib/utils'

interface TimeLeftProps {
  secondsLeft: number
  running: boolean
  /** For a session without a Task, which has no title to show. */
  headline?: boolean
}

function formatEnd(secondsFromNow: number) {
  return formatClock(new Date(Date.now() + secondsFromNow * 1000))
}

/** The time left in a session. In whole minutes, so that nothing ticks. */
export function TimeLeft({ secondsLeft, running, headline }: TimeLeftProps) {
  return (
    <div className="text-foreground">
      <p role="timer" className={cn(headline ? 'text-3xl font-semibold leading-tight tracking-tight sm:text-4xl' : 'text-lg')}>
        {formatMinutesLeft(secondsLeft)}
      </p>
      <p className="mt-1 text-sm">{running ? `Until ${formatEnd(secondsLeft)}` : 'Paused'}</p>
    </div>
  )
}
