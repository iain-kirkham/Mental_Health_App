import type { QueryClient } from "@tanstack/react-query";
import * as api from "@/lib/tasks-api";
import type { TaskRequestDTO, TaskResponseDTO } from "@/types";
import { applyChange, type TaskChange } from "./taskChanges";

type GetToken = () => Promise<string | null>;

/** Every cached Task list has a key starting with this, followed by its first and last day. */
const TASKS = "tasks";
export const TASK_CHANGES = ["task-changes"] as const;

/** The change was to something that was never added, which the user has already been told about. */
export class NeverAddedError extends Error {}

/**
 * The one owner of cached Tasks. The query cache only ever holds what the server has confirmed.
 * Changes still being saved are pending mutations, applied on top whenever Tasks are read. So
 * temporary ids are never written to browser storage, reloading Tasks can't hide an unsaved
 * change, and a change that fails is undone just by no longer being pending.
 *
 * Changes are saved one at a time, in the order they were made (see useTasksForWeek), so each
 * starts from the result of the one before.
 */
function createTaskCache(queryClient: QueryClient) {
  const realIds = new Map<number, number>();
  let lastTempId = 0;

  const resolve = (id: number) => realIds.get(id) ?? id;
  const isTemporary = (id: number) => id < 0;
  const savedId = (id: number) => {
    const saved = resolve(id);
    if (isTemporary(saved)) throw new NeverAddedError();
    return saved;
  };

  const updateLists = (update: (tasks: TaskResponseDTO[]) => TaskResponseDTO[]) =>
    queryClient.setQueriesData<TaskResponseDTO[]>({ queryKey: [TASKS] }, (tasks) => tasks && update(tasks));

  /** Puts a Task from the server into every list whose days it belongs to, and out of the rest. */
  const putTask = (saved: TaskResponseDTO) => {
    for (const { queryKey } of queryClient.getQueryCache().findAll({ queryKey: [TASKS] })) {
      const [, firstDay, lastDay = firstDay] = queryKey as [string, string, string?];
      const belongs = !saved.archived && firstDay <= saved.scheduledDate && saved.scheduledDate <= lastDay;
      queryClient.setQueryData<TaskResponseDTO[]>(queryKey, (tasks) => {
        if (!tasks) return tasks;
        if (!belongs) return tasks.filter((task) => task.id !== saved.id);
        return tasks.some((task) => task.id === saved.id)
          ? tasks.map((task) => (task.id === saved.id ? saved : task))
          : [...tasks, saved];
      });
    }
  };

  const confirmedTask = async (id: number, getToken: GetToken) => {
    for (const [, tasks] of queryClient.getQueriesData<TaskResponseDTO[]>({ queryKey: [TASKS] })) {
      const task = tasks?.find((candidate) => candidate.id === id);
      if (task) return task;
    }
    return api.getTaskById(id, getToken);
  };

  /** The endpoint replaces the whole Task, so the rest of it comes from the confirmed copy. */
  const editTask = async (id: number, changes: Partial<TaskRequestDTO>, getToken: GetToken) => {
    const task = await confirmedTask(id, getToken);
    const request: TaskRequestDTO = {
      title: task.title,
      description: task.description,
      scheduledDate: task.scheduledDate,
      startTime: task.startTime,
      endTime: task.endTime,
      completed: task.completed,
      sortOrder: task.sortOrder,
      plannedMinutes: task.plannedMinutes,
      category: task.category,
      archived: task.archived,
      priority: task.priority,
      ...changes,
    };
    putTask(await api.updateTask(id, request, getToken));
  };

  const patchSubtasks = (
    taskId: number,
    update: (subtasks: TaskResponseDTO["subtasks"]) => TaskResponseDTO["subtasks"]
  ) => updateLists((tasks) => tasks.map((t) => (t.id === taskId ? { ...t, subtasks: update(t.subtasks) } : t)));

  /** Sends a change to the server and records what the server says came of it. */
  const save = async (change: TaskChange, getToken: GetToken): Promise<void> => {
    switch (change.type) {
      case "addTask": {
        const created = await api.createTask(change.request, getToken);
        realIds.set(change.tempId, created.id);
        return putTask(created);
      }
      case "editTask":
        return editTask(savedId(change.id), change.changes, getToken);
      case "correctActualMinutes":
        return putTask(await api.updateActualMinutes(savedId(change.id), change.minutes, getToken));
      case "setCompletion":
        return putTask(await api.updateCompletion(savedId(change.id), change.completed, getToken));
      case "moveTask": {
        const id = savedId(change.id);
        // A Task in this day that couldn't be added is left out, or the server would refuse the rest.
        const order = change.order.map(resolve).filter((taskId) => !isTemporary(taskId));
        if ((await confirmedTask(id, getToken)).scheduledDate !== change.dateKey) {
          await editTask(id, { scheduledDate: change.dateKey, sortOrder: order.indexOf(id) }, getToken);
        }
        const reordered = await api.reorderTasks(order.map((taskId, sortOrder) => ({ id: taskId, sortOrder })), getToken);
        return reordered.forEach(putTask);
      }
      case "archiveTask":
      case "deleteTask": {
        const id = savedId(change.id);
        await (change.type === "archiveTask" ? api.archiveTask(id, getToken) : api.deleteTask(id, getToken));
        updateLists((tasks) => tasks.filter((task) => task.id !== id));
        return;
      }
      case "addSubtask": {
        const taskId = savedId(change.taskId);
        const created = await api.createSubtask(taskId, change.request, getToken);
        realIds.set(change.tempId, created.id);
        patchSubtasks(taskId, (subtasks) => [...subtasks.filter((s) => s.id !== created.id), created]);
        return;
      }
      case "editSubtask": {
        const [taskId, id] = [savedId(change.taskId), savedId(change.id)];
        const subtask = (await confirmedTask(taskId, getToken)).subtasks.find((s) => s.id === id);
        if (!subtask) throw new Error("Unable to update subtask.");
        const { title, completed, sortOrder, plannedMinutes } = subtask;
        const request = { title, completed, sortOrder, plannedMinutes, ...change.changes };
        const updated = await api.updateSubtask(taskId, id, request, getToken);
        patchSubtasks(taskId, (subtasks) => subtasks.map((s) => (s.id === id ? updated : s)));
        return;
      }
      case "deleteSubtask": {
        const [taskId, id] = [savedId(change.taskId), savedId(change.id)];
        await api.deleteSubtask(taskId, id, getToken);
        patchSubtasks(taskId, (subtasks) => subtasks.filter((s) => s.id !== id));
        return;
      }
    }
  };

  return {
    resolve,
    save,

    /** An id for something not saved yet. */
    newTempId: () => (lastTempId = Math.min(lastTempId - 1, -Date.now())),

    /** Confirmed Tasks with changes still being saved applied on top. */
    withPending: (confirmed: TaskResponseDTO[], firstDay: string, lastDay: string) =>
      queryClient
        .getMutationCache()
        .findAll({ mutationKey: TASK_CHANGES, status: "pending" })
        .reduce((tasks, mutation) => applyChange(tasks, mutation.state.variables as TaskChange, resolve), confirmed)
        .filter((task) => firstDay <= task.scheduledDate && task.scheduledDate <= lastDay),

    /** Shows a total the timer has just saved, without waiting for Tasks to reload. */
    recordActualMinutes: (id: number, actualMinutes: number) =>
      updateLists((tasks) => tasks.map((task) => (task.id === id ? { ...task, actualMinutes } : task))),

    /** Reloads Tasks. Safe at any time: it can't hide changes that are still being saved. */
    refresh: () => void queryClient.invalidateQueries({ queryKey: [TASKS] }),
  };
}

const caches = new WeakMap<QueryClient, ReturnType<typeof createTaskCache>>();

export function taskCache(queryClient: QueryClient) {
  let cache = caches.get(queryClient);
  if (!cache) caches.set(queryClient, (cache = createTaskCache(queryClient)));
  return cache;
}
