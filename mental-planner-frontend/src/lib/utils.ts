import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDateTime(dateTime: string | null): string {
  if (!dateTime) return 'Unknown'
  const date = new Date(dateTime)
  if (isNaN(date.getTime())) return dateTime
  return date.toLocaleString('en-GB', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** A time of day the way the browser's language writes it, e.g. "14:00" or "2:00 PM". */
export function formatClock(time: Date): string {
  return time.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

/** A whole hour from 0 to 23, e.g. "14:00" or "2 PM". */
export function formatHour(hour: number): string {
  const { hour12 } = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions()
  if (!hour12) return `${String(hour).padStart(2, '0')}:00`
  return `${((hour + 11) % 12) + 1} ${hour < 12 ? 'AM' : 'PM'}`
}

/** Minutes in words, e.g. "1h 40m". */
export function formatHoursAndMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest}m`
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`
}

/** What a Task has taken of what was planned, e.g. "25m of 1h 30m"; null when there is neither. */
export function formatSpentOfPlanned(spent: number, planned: number): string | null {
  if (spent > 0 && planned > 0) return `${formatHoursAndMinutes(spent)} of ${formatHoursAndMinutes(planned)}`
  if (spent > 0) return `${formatHoursAndMinutes(spent)} spent`
  return planned > 0 ? formatHoursAndMinutes(planned) : null
}
