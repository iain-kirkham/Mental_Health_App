import { createElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import useTasksForWeek from "./useTasksForWeek";
import * as api from "@/lib/tasks-api";
import { timer } from "@/timer/timer";

vi.mock("@/lib/tasks-api");
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const getToken = async () => "token";

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return renderHook(() => useTasksForWeek("2026-12-21", "2026-12-27", getToken), {
    wrapper: ({ children }) => createElement(QueryClientProvider, { client: queryClient }, children),
  });
}

describe("useTasksForWeek and the timer", () => {
  const taskCompleted = vi.spyOn(timer, "taskCompleted");
  const taskDeleted = vi.spyOn(timer, "taskDeleted");

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getTasksForDateRange).mockResolvedValue([]);
  });

  it("tells the timer when a Task is completed, but not when it is reopened", () => {
    const { result } = setup();
    act(() => result.current.setTaskCompletion(1, false));
    expect(taskCompleted).not.toHaveBeenCalled();
    act(() => result.current.setTaskCompletion(1, true));
    expect(taskCompleted).toHaveBeenCalledWith(1);
  });

  it("tells the timer about a delete only once it succeeds", async () => {
    const { result } = setup();
    vi.mocked(api.deleteTask).mockRejectedValueOnce(new Error("nope"));
    act(() => result.current.removeTask(1));
    await waitFor(() => expect(api.deleteTask).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(taskDeleted).not.toHaveBeenCalled();

    vi.mocked(api.deleteTask).mockResolvedValueOnce();
    act(() => result.current.removeTask(1));
    await waitFor(() => expect(taskDeleted).toHaveBeenCalledWith(1, expect.any(Number)));
  });
});
