import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getTasksForDateRange } from "@/lib/tasks-api";
import { toFriendlyMessage } from "@/lib/connectivity";
import { NeverAddedError, TASK_CHANGES, taskCache } from "@/tasks/taskCache";
import { orderAfterMove, type TaskChange } from "@/tasks/taskChanges";
import { timer } from "@/timer/timer";
import type { SubtaskRequestDTO, TaskPriority, TaskRequestDTO, TaskResponseDTO } from "@/types";

const FAILURE_MESSAGES: Record<TaskChange["type"], string> = {
  addTask: "Unable to add task.",
  editTask: "Unable to update task.",
  correctActualMinutes: "Unable to save tracked time.",
  setCompletion: "Unable to update task.",
  moveTask: "Unable to move task.",
  archiveTask: "Unable to archive task.",
  deleteTask: "Unable to delete task.",
  addSubtask: "Unable to add subtask.",
  editSubtask: "Unable to update subtask.",
  deleteSubtask: "Unable to delete subtask.",
};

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
  getToken: () => Promise<string | null>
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

  const pending = useMutationState({
    filters: { mutationKey: TASK_CHANGES, status: "pending" },
    select: (mutation) => mutation.state.variables,
  });
  const tasks = useMemo(
    () => cache.withPending(query.data ?? [], startDate, endDate),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- withPending reads the changes in `pending`
    [cache, query.data, pending, startDate, endDate]
  );

  const { mutate: change } = useMutation({
    mutationKey: TASK_CHANGES,
    // Sharing a scope makes changes save one at a time, in the order they were made.
    scope: { id: TASK_CHANGES[0] },
    mutationFn: (taskChange: TaskChange) => cache.save(taskChange, getToken),
    onSuccess: (_result, saved) => {
      // Only once it has really gone: a failed delete should leave the Task's Run alone.
      if (saved.type === "deleteTask") timer.taskDeleted(cache.resolve(saved.id), saved.deletedAt);
    },
    onError: (error, failed) => {
      if (error instanceof NeverAddedError) return;
      toast.error(toFriendlyMessage(error, FAILURE_MESSAGES[failed.type]));
    },
    onSettled: () => cache.refresh(),
  });

  /** The Tasks as of now, rather than as of the last render. */
  const currentTasks = () =>
    cache.withPending(queryClient.getQueryData<TaskResponseDTO[]>(queryKey) ?? [], startDate, endDate);

  /** Finds a Task by its id, or by the temporary id it had before it was saved. */
  const findTask = useCallback(
    (id: number | null) => (id === null ? null : tasks.find((task) => task.id === cache.resolve(id)) ?? null),
    [cache, tasks]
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

    change({
      type: "addTask",
      tempId: cache.newTempId(),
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
    if (completed) timer.taskCompleted(cache.resolve(id));
    change({ type: "setCompletion", id, completed });
  };

  const moveTask = (id: number, dateKey: string, index: number) => {
    const current = currentTasks();
    const taskId = cache.resolve(id);
    if (!current.some((task) => task.id === taskId)) return;
    change({ type: "moveTask", id: taskId, dateKey, order: orderAfterMove(current, taskId, dateKey, index) });
  };

  const addSubtask = (taskId: number, title: string) => {
    const trimmed = title.trim();
    const parent = currentTasks().find((task) => task.id === cache.resolve(taskId));
    if (!trimmed || !parent) return;

    const request = { title: trimmed, completed: false, sortOrder: parent.subtasks.length, plannedMinutes: null };
    change({ type: "addSubtask", taskId, tempId: cache.newTempId(), request });
  };

  return {
    tasks,
    isLoading,
    findTask,
    addTask,
    updateTask: (id: number, changes: Partial<TaskRequestDTO>) => change({ type: "editTask", id, changes }),
    correctActualMinutes: (id: number, minutes: number) => change({ type: "correctActualMinutes", id, minutes }),
    setTaskCompletion,
    removeTask: (id: number) => change({ type: "deleteTask", id, deletedAt: Date.now() }),
    moveTask,
    archiveTask: (id: number) => change({ type: "archiveTask", id }),
    addSubtask,
    updateSubtaskItem: (taskId: number, id: number, changes: Partial<SubtaskRequestDTO>) =>
      change({ type: "editSubtask", taskId, id, changes }),
    removeSubtaskItem: (taskId: number, id: number) => change({ type: "deleteSubtask", taskId, id }),
  };
}
