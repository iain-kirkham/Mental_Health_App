import { addMinutes, differenceInMinutes, set } from "date-fns";
import type { TaskResponseDTO } from "@/types";

/**
 * Time boxes: where a Task sits on the Today timeline (see CONTEXT.md). Everything that turns
 * pixels into times, times into pixels, or keeps a box and its Task's planned time in step is here.
 * Functions returning changes only describe them; the caller saves them.
 */

export const GRID_START_HOUR = 6;
export const GRID_HOURS = 16;
export const HOUR_HEIGHT = 64;

const GRID_MINUTES = GRID_HOURS * 60;
const STEP_MINUTES = 15;
const DEFAULT_MINUTES = 30;
const MIN_HEIGHT = 22;

type BoxedTask = Pick<TaskResponseDTO, "startTime" | "endTime" | "plannedMinutes">;
export type TimeBoxChanges = Partial<BoxedTask>;

export const NOT_BOXED: TimeBoxChanges = { startTime: null, endTime: null };

const toPixels = (minutes: number) => (minutes / 60) * HOUR_HEIGHT;
const toSteps = (pixels: number) => Math.round(((pixels / HOUR_HEIGHT) * 60) / STEP_MINUTES) * STEP_MINUTES;
const minutesFromGridStart = (time: Date) => (time.getHours() - GRID_START_HOUR) * 60 + time.getMinutes();

function boxOf(task: BoxedTask) {
  if (!task.startTime || !task.endTime) return null;
  const start = new Date(task.startTime);
  const minutes = Math.max(STEP_MINUTES, differenceInMinutes(new Date(task.endTime), start));
  return { start, minutes };
}

function boxFrom(start: Date, minutes: number): TimeBoxChanges {
  return { startTime: start.toISOString(), endTime: addMinutes(start, minutes).toISOString() };
}

/** The Task was dropped this far down the grid. A box keeps its length when moved; a new one takes
 * the Task's planned time, or becomes its planned time if it had none. */
export function placeAt(task: BoxedTask, pixelsFromTop: number, day: Date): TimeBoxChanges {
  const box = boxOf(task);
  const minutes = box?.minutes ?? (task.plannedMinutes || DEFAULT_MINUTES);
  const offset = Math.max(0, Math.min(toSteps(pixelsFromTop), GRID_MINUTES - minutes));
  const gridStart = set(day, { hours: GRID_START_HOUR, minutes: 0, seconds: 0, milliseconds: 0 });
  const placed = boxFrom(addMinutes(gridStart, offset), minutes);
  return box ? placed : { ...placed, plannedMinutes: minutes };
}

/** The box's bottom edge was dragged this far. Its new length is also the new planned time. Null if
 * nothing changes. */
export function stretchBy(task: BoxedTask, pixels: number): TimeBoxChanges | null {
  const box = boxOf(task);
  const added = toSteps(pixels);
  if (!box || added === 0) return null;
  const room = GRID_MINUTES - minutesFromGridStart(box.start);
  const minutes = Math.max(STEP_MINUTES, Math.min(box.minutes + added, room));
  return { endTime: addMinutes(box.start, minutes).toISOString(), plannedMinutes: minutes };
}

/** The planned time was edited by hand. A box follows it, but never becomes too short to see. */
export function replan(task: BoxedTask, plannedMinutes: number): TimeBoxChanges {
  const box = boxOf(task);
  if (!box) return { plannedMinutes };
  const minutes = Math.max(STEP_MINUTES, plannedMinutes);
  return { plannedMinutes, endTime: addMinutes(box.start, minutes).toISOString() };
}

/** Where to draw the Task's box, cut off at the edges of the grid. Null if there is none to draw. */
export function layoutOf(task: BoxedTask) {
  const box = boxOf(task);
  if (!box) return null;
  // Measured from the start, as the end may be past midnight.
  const from = minutesFromGridStart(box.start);
  const top = Math.max(0, from);
  const bottom = Math.min(GRID_MINUTES, from + box.minutes);
  if (bottom <= top) return null;
  return { top: toPixels(top), height: Math.max(MIN_HEIGHT, toPixels(bottom - top)) };
}

/** How far down the grid this time of day is, or null if it is outside the grid. */
export function offsetOf(time: Date): number | null {
  const minutes = minutesFromGridStart(time);
  return minutes < 0 || minutes > GRID_MINUTES ? null : toPixels(minutes);
}
