import { createContext, useContext } from "react";
import type useTasksForWeek from "@/hooks/useTasksForWeek";
import type { TaskResponseDTO } from "@/types";

/** Everything the user can do to a Task from inside the planner. */
export type TaskActions = Omit<ReturnType<typeof useTasksForWeek>, "tasks" | "isLoading" | "findTask"> & {
  /** Shows the Task's details. */
  openDetail: (task: TaskResponseDTO) => void;
  /** Shows the Task on its own, to work on it. */
  openFocus: (task: TaskResponseDTO) => void;
};

const TaskActionsContext = createContext<TaskActions | null>(null);

/** The planner page provides these, since adding and moving Tasks depends on the week it has loaded. */
export const TaskActionsProvider = TaskActionsContext.Provider;

export function useTaskActions(): TaskActions {
  const actions = useContext(TaskActionsContext);
  if (!actions) throw new Error("useTaskActions needs a TaskActionsProvider around it");
  return actions;
}
