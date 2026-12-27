import { cn } from '@/lib/utils'

type Props<T> = {
  /** What is being chosen, for screen readers. */
  label: string
  options: { label: string; value: T }[]
  value: T
  onChange: (value: T) => void
  /** Bigger buttons on touch screens. */
  roomy?: boolean
}

/** A row of buttons of which exactly one is on. */
export default function PillToggle<T>({ label, options, value, onChange, roomy }: Props<T>) {
  return (
    <div className="flex w-fit items-center gap-1 rounded-full bg-muted/60 p-1" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            'rounded-full px-3 py-1 text-xs font-medium transition-colors',
            roomy && 'pointer-coarse:py-2.5',
            option.value === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
