import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useInBrowser } from "@/hooks/useInBrowser";
import type { GetToken } from "@/lib/backend";
import { getTasksForDateRange } from "@/lib/tasks-api";
import { toFriendlyMessage } from "@/lib/connectivity";
import { changeQueue } from "@/tasks/changeQueue";
import { taskCache } from "@/tasks/taskCache";
import { orderAfterMove } from "@/tasks/taskChanges";
import { timer } from "@/timer/timer";
import type { SubtaskRequestDTO, TaskRequestDTO, TaskResponseDTO } from "@/types";

const POSITIONS_START = Date.UTC(2026, 0, 1);
let lastUnseenPosition = 0;

/** A position after every Task already in a day, for a day whose Tasks aren't loaded. The seconds
 * since 2026 are far above the positions of Tasks arranged by hand, and go up with every use. They
 * fit the backend's 32-bit numbers until 2094. */
const endOfUnseenDay = () =>
  (lastUnseenPosition = Math.max(lastUnseenPosition + 1, Math.floor((Date.now() - POSITIONS_START) / 1000)));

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
  // PersistQueryClientProvider's `isRestoring` flag can make useQuery's optimistic result differ
  // between the server render and the client's first hydration pass, so both say "loading".
  const hasMounted = useInBrowser();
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

  const isLoaded = (dateKey: string) =>
    startDate <= dateKey && dateKey <= endDate && queryClient.getQueryData(queryKey) !== undefined;

  /** Finds a Task by its id, or by the temporary id it had before it was saved. */
  const findTask = useCallback(
    (id: number | null) => (id === null ? null : tasks.find((task) => task.id === changeQueue.resolve(id)) ?? null),
    [tasks]
  );

  const queueSubtask = (taskId: number, title: string, sortOrder: number) =>
    changeQueue.add({
      type: "addSubtask",
      taskId,
      tempId: changeQueue.newTempId(),
      request: { title, completed: false, sortOrder, plannedMinutes: null },
    });

  const addTask = (
    dateKey: string,
    title: string,
    details?: {
      description?: string | null;
      category?: string | null;
      plannedMinutes?: number | null;
      dueDate?: string | null;
      important?: boolean | null;
      urgent?: boolean | null;
      /** The titles of its Subtasks, in order. */
      subtasks?: string[];
    }
  ) => {
    const trimmed = title.trim();
    if (!trimmed) return;

    const sortOrder = isLoaded(dateKey)
      ? currentTasks()
          .filter((task) => task.scheduledDate === dateKey)
          .reduce((max, task) => Math.max(max, task.sortOrder), -1) + 1
      : endOfUnseenDay();

    const taskId = changeQueue.newTempId();
    changeQueue.add({
      type: "addTask",
      tempId: taskId,
      request: {
        title: trimmed,
        description: details?.description ?? null,
        scheduledDate: dateKey,
        startTime: null,
        endTime: null,
        completed: false,
        sortOrder,
        plannedMinutes: details?.plannedMinutes ?? null,
        category: details?.category ?? null,
        archived: false,
        dueDate: details?.dueDate ?? null,
        important: details?.important ?? null,
        urgent: details?.urgent ?? null,
      },
    });
    (details?.subtasks ?? [])
      .map((subtask) => subtask.trim())
      .filter(Boolean)
      .forEach((subtask, index) => queueSubtask(taskId, subtask, index));
  };

  const setTaskCompletion = (id: number, completed: boolean) => {
    if (completed) timer.taskCompleted(changeQueue.resolve(id));
    changeQueue.add({ type: "setCompletion", id, completed });
  };

  /** Moves a Task to `index` in a day, or to the end of it. In a day that isn't loaded, always to the end. */
  const moveTask = (id: number, dateKey: string, index = Infinity) => {
    const current = currentTasks();
    const taskId = changeQueue.resolve(id);
    if (!current.some((task) => task.id === taskId)) return;
    if (!isLoaded(dateKey)) {
      changeQueue.add({ type: "editTask", id: taskId, changes: { scheduledDate: dateKey, sortOrder: endOfUnseenDay() } });
      return;
    }
    changeQueue.add({ type: "moveTask", id: taskId, dateKey, order: orderAfterMove(current, taskId, dateKey, index) });
  };

  const addSubtask = (taskId: number, title: string) => {
    const trimmed = title.trim();
    const parent = currentTasks().find((task) => task.id === changeQueue.resolve(taskId));
    if (!trimmed || !parent) return;

    queueSubtask(taskId, trimmed, parent.subtasks.length);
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
