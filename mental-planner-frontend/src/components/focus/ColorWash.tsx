import { cn } from '@/lib/utils'

interface ColorWashProps {
  secondsLeft: number
  lengthSeconds: number
  running: boolean
  /** The background class of the color, such as a category's `dot`. */
  colorClass: string
}

/**
 * Slowly fills its (relative, overflow-hidden) parent with color over a session. It is the only
 * thing that moves, so there is nothing ticking to look at.
 */
export function ColorWash({ secondsLeft, lengthSeconds, running, colorClass }: ColorWashProps) {
  const done = lengthSeconds > 0 ? 1 - secondsLeft / lengthSeconds : 0
  return (
    <div
      aria-hidden="true"
      data-testid="color-wash"
      style={{ height: `${done * 100}%` }}
      className={cn(
        'pointer-events-none absolute inset-x-0 bottom-0 dark:[mask-image:linear-gradient(to_top,black,rgb(0_0_0/0.4))]',
        'transition-[height,opacity] duration-1000 ease-linear motion-reduce:transition-none',
        running ? 'opacity-15 dark:opacity-25' : 'opacity-10 dark:opacity-15',
        colorClass
      )}
    />
  )
}
