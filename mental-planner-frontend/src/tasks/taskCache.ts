import type { QueryClient } from "@tanstack/react-query";
import { isGone, type GetToken } from "@/lib/backend";
import * as api from "@/lib/tasks-api";
import type { TaskRequestDTO, TaskResponseDTO } from "@/types";
import { changeQueue } from "./changeQueue";
import { applyChange, type TaskChange } from "./taskChanges";

/** Every cached Task list has a key starting with this, followed by its first and last day. */
const TASKS = "tasks";

/** The change was to something that was never added, which the user has already been told about. */
export class NeverAddedError extends Error {}

/**
 * The one owner of cached Tasks. The query cache only ever holds what the server has confirmed.
 * Changes still being saved are in the changeQueue, and applied on top whenever Tasks are read. So
 * reloading Tasks can't hide an unsaved change, and a change that fails is undone just by leaving
 * the queue.
 */
function createTaskCache(queryClient: QueryClient) {
  const { resolve, isTemporary } = changeQueue;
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

  /** The endpoint replaces the whole Task, so the rest of it must be up to date: the change may
   * have been waiting for a while, and the cached copy may be older still. */
  const editTask = async (task: TaskResponseDTO, changes: Partial<TaskRequestDTO>, getToken: GetToken) => {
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
      dueDate: task.dueDate,
      important: task.important,
      urgent: task.urgent,
      ...changes,
    };
    putTask(await api.updateTask(task.id, request, getToken));
  };

  const patchSubtasks = (
    taskId: number,
    update: (subtasks: TaskResponseDTO["subtasks"]) => TaskResponseDTO["subtasks"]
  ) => updateLists((tasks) => tasks.map((t) => (t.id === taskId ? { ...t, subtasks: update(t.subtasks) } : t)));

  /** Adds something once, even if an earlier attempt arrived and only its reply was lost. */
  const addOnce = async <T extends { id: number; title: string; sortOrder: number }>(
    { tempId, request }: { tempId: number; request: { title: string; sortOrder: number } },
    retry: boolean,
    loadExisting: () => Promise<T[]>,
    create: () => Promise<T>
  ): Promise<T | null> => {
    if (!isTemporary(resolve(tempId))) return null;
    const arrived = retry
      ? (await loadExisting()).find((it) => it.title === request.title && it.sortOrder === request.sortOrder)
      : undefined;
    const added = arrived ?? (await create());
    changeQueue.rememberRealId(tempId, added.id);
    return added;
  };

  const ignoreIfGone = (error: unknown) => {
    if (!isGone(error)) throw error;
  };

  /** Sends a change to the server and records what the server says came of it. `retry` means it may
   * have arrived before. */
  const save = async (change: TaskChange, retry: boolean, getToken: GetToken): Promise<void> => {
    switch (change.type) {
      case "addTask": {
        const { request } = change;
        const added = await addOnce(
          change,
          retry,
          () => api.getTasksForDate(request.scheduledDate, getToken),
          () => api.createTask(request, getToken)
        );
        if (added) putTask(added);
        return;
      }
      case "editTask":
        return editTask(await api.getTaskById(savedId(change.id), getToken), change.changes, getToken);
      case "correctActualMinutes":
        return putTask(await api.updateActualMinutes(savedId(change.id), change.minutes, getToken));
      case "setCompletion":
        return putTask(await api.updateCompletion(savedId(change.id), change.completed, getToken));
      case "moveTask": {
        const id = savedId(change.id);
        // A Task in this day that couldn't be added is left out, or the server would refuse the rest.
        const order = change.order.map(resolve).filter((taskId) => !isTemporary(taskId));
        const task = await api.getTaskById(id, getToken);
        if (task.scheduledDate !== change.dateKey) {
          await editTask(task, { scheduledDate: change.dateKey, sortOrder: order.indexOf(id) }, getToken);
        }
        const reordered = await api.reorderTasks(order.map((taskId, sortOrder) => ({ id: taskId, sortOrder })), getToken);
        return reordered.forEach(putTask);
      }
      case "archiveTask":
      case "deleteTask": {
        const id = savedId(change.id);
        await (change.type === "archiveTask" ? api.archiveTask(id, getToken) : api.deleteTask(id, getToken)).catch(ignoreIfGone);
        updateLists((tasks) => tasks.filter((task) => task.id !== id));
        return;
      }
      case "addSubtask": {
        const taskId = savedId(change.taskId);
        const added = await addOnce(
          change,
          retry,
          async () => (await api.getTaskById(taskId, getToken)).subtasks,
          () => api.createSubtask(taskId, change.request, getToken)
        );
        if (added) patchSubtasks(taskId, (subtasks) => [...subtasks.filter((s) => s.id !== added.id), added]);
        return;
      }
      case "editSubtask": {
        const [taskId, id] = [savedId(change.taskId), savedId(change.id)];
        const subtask = (await api.getTaskById(taskId, getToken)).subtasks.find((s) => s.id === id);
        if (!subtask) throw new Error("Unable to update subtask.");
        const { title, completed, sortOrder, plannedMinutes } = subtask;
        const request = { title, completed, sortOrder, plannedMinutes, ...change.changes };
        const updated = await api.updateSubtask(taskId, id, request, getToken);
        patchSubtasks(taskId, (subtasks) => subtasks.map((s) => (s.id === id ? updated : s)));
        return;
      }
      case "deleteSubtask": {
        const [taskId, id] = [savedId(change.taskId), savedId(change.id)];
        await api.deleteSubtask(taskId, id, getToken).catch(ignoreIfGone);
        patchSubtasks(taskId, (subtasks) => subtasks.filter((s) => s.id !== id));
        return;
      }
    }
  };

  return {
    save,

    /** Confirmed Tasks with changes still being saved applied on top. */
    withPending: (confirmed: TaskResponseDTO[], pending: TaskChange[], firstDay: string, lastDay: string) =>
      pending
        .reduce((tasks, change) => applyChange(tasks, change, resolve), confirmed)
        .filter((task) => firstDay <= task.scheduledDate && task.scheduledDate <= lastDay),

    /** A Task from whichever list has it, or null if it isn't loaded. */
    find: (id: number): TaskResponseDTO | null =>
      queryClient
        .getQueriesData<TaskResponseDTO[]>({ queryKey: [TASKS] })
        .flatMap(([, tasks]) => tasks ?? [])
        .find((task) => task.id === resolve(id)) ?? null,

    /** Shows a total the timer has just saved, without waiting for Tasks to reload. */
    recordActualMinutes: (id: number, actualMinutes: number) =>
      updateLists((tasks) => tasks.map((task) => (task.id === id ? { ...task, actualMinutes } : task))),

    /** Reloads Tasks. Safe at any time: it can't hide changes that are still being saved. */
    refresh: () => queryClient.invalidateQueries({ queryKey: [TASKS] }),
  };
}

const caches = new WeakMap<QueryClient, ReturnType<typeof createTaskCache>>();

export function taskCache(queryClient: QueryClient) {
  let cache = caches.get(queryClient);
  if (!cache) caches.set(queryClient, (cache = createTaskCache(queryClient)));
  return cache;
}
