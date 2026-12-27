import { createElement, Fragment } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { expect, vi, type MockedObject } from "vitest";
import type { TaskActions } from "./taskActions";
import type { TaskResponseDTO } from "@/types";

export const DAY = "2026-12-24";

export function task(overrides: Partial<TaskResponseDTO> & { id: number }): TaskResponseDTO {
  return {
    title: `Task ${overrides.id}`, description: null, scheduledDate: DAY, startTime: null, endTime: null,
    completed: false, sortOrder: 0, plannedMinutes: null, actualMinutes: 0, category: null, archived: false,
    dueDate: null, important: null, urgent: null, subtasks: [], ...overrides,
  };
}

/** Task actions that only record what was asked of them. */
export const fakeTaskActions = () =>
  ({
    addTask: vi.fn(), updateTask: vi.fn(), correctActualMinutes: vi.fn(), setTaskCompletion: vi.fn(), removeTask: vi.fn(),
    moveTask: vi.fn(), archiveTask: vi.fn(), addSubtask: vi.fn(), updateSubtask: vi.fn(), removeSubtask: vi.fn(),
    openDetail: vi.fn(), openFocus: vi.fn(),
  }) satisfies TaskActions;

type MockedApi = MockedObject<typeof import("@/lib/tasks-api")>;

/**
 * Renders useTasksForWeek with the real cache, queue and bridge over a server holding these Tasks.
 * The test file must mock "@/lib/tasks-api" (keeping its errors), "sonner" and "@clerk/nextjs".
 * Every call is like a page load: the modules are fresh, but browser storage is kept.
 * Reloads of the week never answer unless the test says so. Unsaved changes are sent straight away,
 * so set up the replies to them in `prepare`.
 */
export async function openPlanner(serverTasks: TaskResponseDTO[], prepare: (api: MockedApi) => void = () => {}) {
  vi.resetModules();
  const api = vi.mocked(await import("@/lib/tasks-api"));
  const { default: useTasksForWeek } = await import("@/hooks/useTasksForWeek");
  const { TaskStoreBridge } = await import("@/components/TaskStoreBridge");
  const { timer } = await import("@/timer/timer");

  api.getTasksForDateRange.mockResolvedValueOnce(serverTasks).mockReturnValue(new Promise(() => {}));
  api.getTaskById.mockImplementation(async (id) => serverTasks.find((it) => it.id === id) ?? task({ id }));
  prepare(api);

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result, unmount } = renderHook(() => useTasksForWeek("2026-12-21", "2026-12-27", async () => "token"), {
    wrapper: ({ children }) =>
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(Fragment, null, createElement(TaskStoreBridge), children)
      ),
  });
  await waitFor(() => expect(queryClient.getQueryData(["tasks", "2026-12-21", "2026-12-27"])).toBeDefined());
  const titles = () => [...result.current.tasks].sort((a, b) => a.sortOrder - b.sortOrder).map((t) => t.title);
  return { result, queryClient, titles, api, timer, close: unmount };
}
