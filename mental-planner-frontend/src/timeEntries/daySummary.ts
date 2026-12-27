import type { TaskResponseDTO, TaskTimeEntryResponseDTO } from "@/types";

/** What happened with one Task on one day. */
export type DayRow = {
  /** Null for the time tracked without a Task. */
  taskId: number | null;
  title: string;
  /** Null if it has none, or if the Task is scheduled for another day. */
  category: string | null;
  /** Whether the Task is scheduled for this day, rather than just having had time spent on it. */
  scheduled: boolean;
  completed: boolean;
  /** Null without an estimate, or if the Task is scheduled for another day. */
  plannedMinutes: number | null;
  /** This day's time only. The Task's Actual minutes cover every day. */
  trackedMinutes: number;
  /** In the order they were recorded. */
  entries: TaskTimeEntryResponseDTO[];
};

export type DaySummary = { trackedMinutes: number; plannedMinutes: number; focusedMinutes: number; rows: DayRow[] };

const totalOf = (entries: TaskTimeEntryResponseDTO[]) => entries.reduce((sum, { minutes }) => sum + minutes, 0);

/**
 * Where a day's time went, against what was planned for it.
 *
 * `tasks` are those scheduled for the day, and `entries` the TaskTimeEntries counted toward it, most
 * recent first. Rows are the scheduled Tasks in their planned order, then other Tasks that had time
 * spent on them, then time without a Task. Moving a Task moves its plan to the new day. Corrections
 * to Actual minutes aren't included, as they leave no entry.
 */
export function summariseDay(tasks: TaskResponseDTO[], entries: TaskTimeEntryResponseDTO[]): DaySummary {
  const byTask = new Map<number | null, TaskTimeEntryResponseDTO[]>();
  for (const entry of [...entries].reverse()) byTask.set(entry.taskId, [...(byTask.get(entry.taskId) ?? []), entry]);

  const planned = [...tasks]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((task): DayRow => {
      const spent = byTask.get(task.id) ?? [];
      byTask.delete(task.id);
      return {
        taskId: task.id,
        title: task.title || "Untitled task",
        category: task.category,
        scheduled: true,
        completed: task.completed,
        plannedMinutes: task.plannedMinutes || null,
        trackedMinutes: totalOf(spent),
        entries: spent,
      };
    });
  const others = [...byTask]
    .sort(([a], [b]) => Number(a === null) - Number(b === null))
    .map(([taskId, spent]): DayRow => ({
      taskId,
      title: taskId === null ? "No Task" : spent[0].taskTitle || "Untitled task",
      category: null,
      scheduled: false,
      completed: false,
      plannedMinutes: null,
      trackedMinutes: totalOf(spent),
      entries: spent,
    }));

  return {
    trackedMinutes: totalOf(entries),
    plannedMinutes: planned.reduce((sum, row) => sum + (row.plannedMinutes ?? 0), 0),
    focusedMinutes: totalOf(entries.filter(({ source }) => source === "FOCUS")),
    rows: [...planned, ...others],
  };
}
