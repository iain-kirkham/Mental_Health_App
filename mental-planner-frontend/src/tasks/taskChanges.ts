import type { SubtaskRequestDTO, TaskRequestDTO, TaskResponseDTO } from "@/types";

/** Something the user did to their Tasks. Ids may be temporary: see `ResolveId`. */
export type TaskChange =
  | { type: "addTask"; tempId: number; request: TaskRequestDTO }
  | { type: "editTask"; id: number; changes: Partial<TaskRequestDTO> }
  | { type: "correctActualMinutes"; id: number; minutes: number }
  | { type: "setCompletion"; id: number; completed: boolean }
  /** `order` is the destination day's Tasks, including the moved one, in their new order. */
  | { type: "moveTask"; id: number; dateKey: string; order: number[] }
  | { type: "archiveTask"; id: number }
  | { type: "deleteTask"; id: number; deletedAt: number }
  | { type: "addSubtask"; taskId: number; tempId: number; request: SubtaskRequestDTO }
  | { type: "editSubtask"; taskId: number; id: number; changes: Partial<SubtaskRequestDTO> }
  | { type: "deleteSubtask"; taskId: number; id: number };

/** Turns the temporary id of something since saved into its real id; returns any other id as it is. */
export type ResolveId = (id: number) => number;

/** The Tasks as they will be once this change is saved. */
export function applyChange(tasks: TaskResponseDTO[], change: TaskChange, resolve: ResolveId): TaskResponseDTO[] {
  const patch = (id: number, update: (task: TaskResponseDTO) => Partial<TaskResponseDTO>) =>
    tasks.map((task) => (task.id === resolve(id) ? { ...task, ...update(task) } : task));

  switch (change.type) {
    case "addTask": {
      const id = resolve(change.tempId);
      if (tasks.some((task) => task.id === id)) return tasks;
      return [...tasks, { ...change.request, id, actualMinutes: 0, subtasks: [] }];
    }
    case "editTask":
      return patch(change.id, () => change.changes);
    case "correctActualMinutes":
      return patch(change.id, () => ({ actualMinutes: change.minutes }));
    case "setCompletion": {
      const { completed } = change;
      return patch(change.id, (task) => ({
        completed,
        subtasks: task.subtasks.map((subtask) => ({ ...subtask, completed })),
      }));
    }
    case "moveTask": {
      const position = new Map(change.order.map((id, index) => [resolve(id), index]));
      return patch(change.id, () => ({ scheduledDate: change.dateKey })).map((task) => ({
        ...task,
        sortOrder: position.get(task.id) ?? task.sortOrder,
      }));
    }
    case "archiveTask":
    case "deleteTask":
      return tasks.filter((task) => task.id !== resolve(change.id));
    case "addSubtask": {
      const id = resolve(change.tempId);
      return patch(change.taskId, ({ subtasks }) => ({
        subtasks: subtasks.some((subtask) => subtask.id === id)
          ? subtasks
          : [...subtasks, { ...change.request, id, taskId: resolve(change.taskId) }],
      }));
    }
    case "editSubtask":
      return patch(change.taskId, ({ subtasks }) => ({
        subtasks: subtasks.map((subtask) =>
          subtask.id === resolve(change.id) ? { ...subtask, ...change.changes } : subtask
        ),
      }));
    case "deleteSubtask":
      return patch(change.taskId, ({ subtasks }) => ({
        subtasks: subtasks.filter((subtask) => subtask.id !== resolve(change.id)),
      }));
  }
}

/** The ids of a day's Tasks after moving one to `index` in it, clamped to the ends of the day. */
export function orderAfterMove(tasks: TaskResponseDTO[], id: number, dateKey: string, index: number): number[] {
  const order = tasks
    .filter((task) => task.scheduledDate === dateKey && task.id !== id)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((task) => task.id);
  order.splice(Math.max(0, Math.min(index, order.length)), 0, id);
  return order;
}
