import { createElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import useTasksForWeek from "./useTasksForWeek";
import * as api from "@/lib/tasks-api";
import type { TaskResponseDTO } from "@/types";

vi.mock("@/lib/tasks-api");
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const getToken = async () => "token";
const task: TaskResponseDTO = {
  id: 1, title: "Write report", description: null, scheduledDate: "2026-12-24", startTime: null, endTime: null,
  completed: false, sortOrder: 0, plannedMinutes: null, actualMinutes: 10, category: null, archived: false,
  priority: "NORMAL", subtasks: [],
};

async function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const hook = renderHook(() => useTasksForWeek("2026-12-21", "2026-12-27", getToken), {
    wrapper: ({ children }) => createElement(QueryClientProvider, { client: queryClient }, children),
  });
  await waitFor(() => expect(hook.result.current.tasks).toHaveLength(1));
  return hook.result;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.getTasksForDateRange).mockResolvedValue([task]);
});

it("corrects a Task's Actual minutes without sending the rest of the Task", async () => {
  vi.mocked(api.updateActualMinutes).mockReturnValue(new Promise(() => {}));
  const result = await setup();

  act(() => result.current.correctActualMinutes(1, 45));

  await waitFor(() => expect(result.current.tasks[0].actualMinutes).toBe(45));
  await waitFor(() => expect(api.updateActualMinutes).toHaveBeenCalledWith(1, 45, getToken));
  expect(api.updateTask).not.toHaveBeenCalled();
});

it("puts the old total back if the correction can't be saved", async () => {
  vi.mocked(api.updateActualMinutes).mockRejectedValue(new Error("nope"));
  const result = await setup();

  act(() => result.current.correctActualMinutes(1, 45));

  await waitFor(() => expect(api.updateActualMinutes).toHaveBeenCalled());
  await waitFor(() => expect(result.current.tasks[0].actualMinutes).toBe(10));
});
