import { useMemo, useSyncExternalStore } from "react";
import { useAuth } from "@clerk/nextjs";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryProblem } from "@/lib/connectivity";
import { getTasksForDate } from "@/lib/tasks-api";
import { changeQueue } from "./changeQueue";
import { taskCache } from "./taskCache";

/** The Tasks scheduled for one day ("YYYY-MM-DD"), including changes still being saved. */
export function useTasksOnDay(date: string) {
  const { getToken } = useAuth();
  const cache = taskCache(useQueryClient());
  const query = useQuery({
    queryKey: ["tasks", date],
    queryFn: () => getTasksForDate(date, getToken),
    refetchOnMount: "always",
  });
  const { data, isLoading } = query;
  const pending = useSyncExternalStore(changeQueue.subscribe, changeQueue.pending, changeQueue.pendingOnServerRender);
  const tasks = useMemo(() => cache.withPending(data ?? [], pending, date, date), [cache, data, pending, date]);
  return {
    tasks,
    isLoading,
    /** Whether `tasks` can be trusted, even if they might be out of date. */
    hasLoaded: data !== undefined,
    errorMessage: queryProblem(query, "Unable to load this day's Tasks."),
  };
}
