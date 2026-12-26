import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { GetToken } from "@/lib/backend";
import { getTasksForDateRange } from "@/lib/tasks-api";
import { toFriendlyMessage } from "@/lib/connectivity";
import { changeQueue } from "@/tasks/changeQueue";
import { taskCache } from "@/tasks/taskCache";
import { orderAfterMove } from "@/tasks/taskChanges";
import { timer } from "@/timer/timer";
import type { SubtaskRequestDTO, TaskPriority, TaskRequestDTO, TaskResponseDTO } from "@/types";

function subscribeNoop() {
  return () => {};
}

/** PersistQueryClientProvider's `isRestoring` flag can make useQuery's optimistic result
 * differ between the server render and the client's first hydration pass (it branches on
 * `environmentManager.isServer()` internally). Gating isLoading behind mount status forces
 * both passes to agree on the loading/skeleton state regardless of that internal timing. */
function useHasMounted(): boolean {
  return useSyncExternalStore(subscribeNoop, () => true, () => false);
}

/** A week's Tasks, including changes still being saved, and everything the user can do to them. */
export default function useTasksForWeek(
  startDate: string,
  endDate: string,
  getToken: GetToken
) {
  const queryClient = useQueryClient();
  const cache = taskCache(queryClient);
  const queryKey = useMemo(() => ["tasks", startDate, endDate] as const, [startDate, endDate]);

  const query = useQuery({
    queryKey,
    queryFn: () => getTasksForDateRange(startDate, endDate, getToken),
  });
  const hasMounted = useHasMounted();
  // `query.isPending` stays true while a fetch is paused offline (no error, no data, no
  // progress) - gating the skeleton on that alone left the board stuck "loading" forever when
  // there's no persisted cache to fall back to. `isPending && isFetching` excludes the paused
  // case, so we fall through to an empty board instead of hanging.
  const isLoading = !hasMounted || query.isLoading;

  useEffect(() => {
    if (!hasMounted || !query.isPaused || query.data) return;
    toast.error("You're offline and no cached tasks are available yet. Reconnect to load your tasks.", {
      id: "tasks-offline-no-cache",
    });
  }, [hasMounted, query.isPaused, query.data]);

  useEffect(() => {
    if (!query.isError) return;
    toast.error(toFriendlyMessage(query.error, "Unable to load tasks."));
  }, [query.isError, query.error]);

  const pending = useSyncExternalStore(
    changeQueue.subscribe,
    changeQueue.pending,
    changeQueue.pendingOnServerRender
  );
  const tasks = useMemo(
    () => cache.withPending(query.data ?? [], pending, startDate, endDate),
    [cache, query.data, pending, startDate, endDate]
  );

  /** The Tasks as of now, rather than as of the last render. */
  const currentTasks = () => {
    const confirmed = queryClient.getQueryData<TaskResponseDTO[]>(queryKey) ?? [];
    return cache.withPending(confirmed, changeQueue.pending(), startDate, endDate);
  };

  /** Finds a Task by its id, or by the temporary id it had before it was saved. */
  const findTask = useCallback(
    (id: number | null) => (id === null ? null : tasks.find((task) => task.id === changeQueue.resolve(id)) ?? null),
    [tasks]
  );

  const addTask = (
    dateKey: string,
    title: string,
    details?: { description?: string | null; category?: string | null; plannedMinutes?: number | null; priority?: TaskPriority }
  ) => {
    const trimmed = title.trim();
    if (!trimmed) return;

    const lastSortOrder = currentTasks()
      .filter((task) => task.scheduledDate === dateKey)
      .reduce((max, task) => Math.max(max, task.sortOrder), -1);

    changeQueue.add({
      type: "addTask",
      tempId: changeQueue.newTempId(),
      request: {
        title: trimmed,
        description: details?.description ?? null,
        scheduledDate: dateKey,
        startTime: null,
        endTime: null,
        completed: false,
        sortOrder: lastSortOrder + 1,
        plannedMinutes: details?.plannedMinutes ?? null,
        category: details?.category ?? null,
        archived: false,
        priority: details?.priority ?? "NORMAL",
      },
    });
  };

  const setTaskCompletion = (id: number, completed: boolean) => {
    if (completed) timer.taskCompleted(changeQueue.resolve(id));
    changeQueue.add({ type: "setCompletion", id, completed });
  };

  /** Moves a Task to `index` in a day, or to the end of it. */
  const moveTask = (id: number, dateKey: string, index = Infinity) => {
    const current = currentTasks();
    const taskId = changeQueue.resolve(id);
    if (!current.some((task) => task.id === taskId)) return;
    changeQueue.add({ type: "moveTask", id: taskId, dateKey, order: orderAfterMove(current, taskId, dateKey, index) });
  };

  const addSubtask = (taskId: number, title: string) => {
    const trimmed = title.trim();
    const parent = currentTasks().find((task) => task.id === changeQueue.resolve(taskId));
    if (!trimmed || !parent) return;

    const request = { title: trimmed, completed: false, sortOrder: parent.subtasks.length, plannedMinutes: null };
    changeQueue.add({ type: "addSubtask", taskId, tempId: changeQueue.newTempId(), request });
  };

  return {
    tasks,
    isLoading,
    findTask,
    addTask,
    updateTask: (id: number, changes: Partial<TaskRequestDTO>) => changeQueue.add({ type: "editTask", id, changes }),
    correctActualMinutes: (id: number, minutes: number) => changeQueue.add({ type: "correctActualMinutes", id, minutes }),
    setTaskCompletion,
    removeTask: (id: number) => changeQueue.add({ type: "deleteTask", id, deletedAt: Date.now() }),
    moveTask,
    archiveTask: (id: number) => changeQueue.add({ type: "archiveTask", id }),
    addSubtask,
    updateSubtask: (taskId: number, id: number, changes: Partial<SubtaskRequestDTO>) =>
      changeQueue.add({ type: "editSubtask", taskId, id, changes }),
    removeSubtask: (taskId: number, id: number) => changeQueue.add({ type: "deleteSubtask", taskId, id }),
  };
}
