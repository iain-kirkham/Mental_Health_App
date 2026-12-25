import { createElement } from "react";
import { dehydrate, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import useTasksForWeek from "./useTasksForWeek";
import * as api from "@/lib/tasks-api";
import type { TaskResponseDTO } from "@/types";

vi.mock("@/lib/tasks-api");
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const DAY = "2026-12-24";
const getToken = async () => "token";

function task(overrides: Partial<TaskResponseDTO> & { id: number }): TaskResponseDTO {
  return {
    title: `Task ${overrides.id}`, description: null, scheduledDate: DAY, startTime: null, endTime: null,
    completed: false, sortOrder: 0, plannedMinutes: null, actualMinutes: 0, category: null, archived: false,
    priority: "NORMAL", subtasks: [], ...overrides,
  };
}

/** A reply the test sends when it is ready. */
function heldReply<T>() {
  let reply!: (value: T) => void;
  let fail!: (error: Error) => void;
  const promise = new Promise<T>((resolve, reject) => {
    reply = resolve;
    fail = reject;
  });
  return { promise, reply, fail };
}

/** Renders the hook over a server holding these Tasks; later loads never answer unless the test says so. */
async function setup(serverTasks: TaskResponseDTO[]) {
  vi.mocked(api.getTasksForDateRange).mockResolvedValueOnce(serverTasks).mockReturnValue(new Promise(() => {}));
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const { result } = renderHook(() => useTasksForWeek("2026-12-21", "2026-12-27", getToken), {
    wrapper: ({ children }) => createElement(QueryClientProvider, { client: queryClient }, children),
  });
  await waitFor(() => expect(result.current.tasks).toHaveLength(serverTasks.length));
  const titles = () => [...result.current.tasks].sort((a, b) => a.sortOrder - b.sortOrder).map((t) => t.title);
  return { result, queryClient, titles };
}

beforeEach(() => vi.resetAllMocks());

describe("a Task the server hasn't confirmed yet", () => {
  it("is shown, but its temporary id is never part of the saved cache", async () => {
    const created = heldReply<TaskResponseDTO>();
    vi.mocked(api.createTask).mockReturnValue(created.promise);
    const { result, queryClient, titles } = await setup([]);

    act(() => result.current.addTask(DAY, "New"));
    await waitFor(() => expect(titles()).toEqual(["New"]));
    expect(JSON.stringify(dehydrate(queryClient).queries)).not.toContain("New");

    await act(async () => created.reply(task({ id: 7, title: "New" })));
    await waitFor(() => expect(result.current.tasks.map((t) => t.id)).toEqual([7]));
    expect(JSON.stringify(dehydrate(queryClient).queries)).toContain('"id":7');
  });

  it("can be edited, and the edit is sent with the real id", async () => {
    const created = heldReply<TaskResponseDTO>();
    const updated = heldReply<TaskResponseDTO>();
    vi.mocked(api.createTask).mockReturnValue(created.promise);
    vi.mocked(api.updateTask).mockReturnValue(updated.promise);
    const { result, titles } = await setup([]);

    act(() => result.current.addTask(DAY, "New"));
    await waitFor(() => expect(titles()).toEqual(["New"]));
    act(() => result.current.updateTask(result.current.tasks[0].id, { title: "Renamed" }));
    await waitFor(() => expect(titles()).toEqual(["Renamed"]));

    await act(async () => created.reply(task({ id: 7, title: "New" })));
    await waitFor(() => expect(api.updateTask).toHaveBeenCalled());
    expect(vi.mocked(api.updateTask).mock.calls[0][0]).toBe(7);
    expect(titles()).toEqual(["Renamed"]);
  });

  it("disappears with a single message if it can't be added, along with edits to it", async () => {
    const created = heldReply<TaskResponseDTO>();
    vi.mocked(api.createTask).mockReturnValue(created.promise);
    const { result, titles } = await setup([]);

    act(() => result.current.addTask(DAY, "New"));
    await waitFor(() => expect(titles()).toEqual(["New"]));
    act(() => result.current.updateTask(result.current.tasks[0].id, { title: "Renamed" }));
    await act(async () => created.fail(new Error("nope")));

    await waitFor(() => expect(titles()).toEqual([]));
    await act(async () => {});
    expect(api.updateTask).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});

describe("a change that fails", () => {
  it("is undone on its own, keeping other changes", async () => {
    const first = heldReply<TaskResponseDTO>();
    vi.mocked(api.updateTask).mockReturnValueOnce(first.promise).mockReturnValue(new Promise(() => {}));
    const { result, titles } = await setup([task({ id: 1, sortOrder: 0 }), task({ id: 2, sortOrder: 1 })]);

    act(() => result.current.updateTask(1, { title: "Fails" }));
    act(() => result.current.updateTask(2, { title: "Kept" }));
    await waitFor(() => expect(titles()).toEqual(["Fails", "Kept"]));

    await act(async () => first.fail(new Error("nope")));
    await waitFor(() => expect(titles()).toEqual(["Task 1", "Kept"]));
  });

  it("is not sent along with the next change to the same Task", async () => {
    const first = heldReply<TaskResponseDTO>();
    vi.mocked(api.updateTask).mockReturnValueOnce(first.promise).mockReturnValue(new Promise(() => {}));
    const { result } = await setup([task({ id: 1 })]);

    act(() => result.current.updateTask(1, { title: "Fails" }));
    act(() => result.current.updateTask(1, { category: "kept" }));
    await act(async () => first.fail(new Error("nope")));

    await waitFor(() => expect(api.updateTask).toHaveBeenCalledTimes(2));
    expect(vi.mocked(api.updateTask).mock.calls[1][1]).toMatchObject({ title: "Task 1", category: "kept" });
  });
});

it("keeps showing an unsaved change when Tasks are reloaded", async () => {
  vi.mocked(api.updateTask).mockReturnValue(new Promise(() => {}));
  const { result, queryClient, titles } = await setup([task({ id: 1 })]);
  act(() => result.current.updateTask(1, { title: "Unsaved" }));
  await waitFor(() => expect(titles()).toEqual(["Unsaved"]));

  vi.mocked(api.getTasksForDateRange).mockResolvedValue([task({ id: 1, plannedMinutes: 30 })]);
  await act(() => queryClient.invalidateQueries({ queryKey: ["tasks"] }));

  await waitFor(() => expect(result.current.tasks[0].plannedMinutes).toBe(30));
  expect(titles()).toEqual(["Unsaved"]);
});

describe("moving a Task", () => {
  const week = [
    task({ id: 1, sortOrder: 0 }), task({ id: 2, sortOrder: 1 }), task({ id: 3, sortOrder: 2 }),
    task({ id: 4, sortOrder: 0, scheduledDate: "2026-12-25" }),
  ];
  const column = (tasks: TaskResponseDTO[], day: string) =>
    tasks.filter((t) => t.scheduledDate === day).sort((a, b) => a.sortOrder - b.sortOrder).map((t) => t.id);

  it.each([
    { name: "within its day", id: 3, day: DAY, index: 0, expected: [3, 1, 2] },
    { name: "to another day", id: 1, day: "2026-12-25", index: 1, expected: [4, 1] },
    { name: "past the end", id: 1, day: "2026-12-25", index: 99, expected: [4, 1] },
    { name: "before the start", id: 1, day: "2026-12-25", index: -5, expected: [1, 4] },
  ])("$name shows and sends the new order", async ({ id, day, index, expected }) => {
    vi.mocked(api.updateTask).mockImplementation(async (taskId, changes) => task({ id: taskId, ...changes }));
    vi.mocked(api.reorderTasks).mockReturnValue(new Promise(() => {}));
    const { result } = await setup(week);

    act(() => result.current.moveTask(id, day, index));

    await waitFor(() => expect(column(result.current.tasks, day)).toEqual(expected));
    await waitFor(() => expect(api.reorderTasks).toHaveBeenCalled());
    expect(vi.mocked(api.reorderTasks).mock.calls[0][0]).toEqual(expected.map((taskId, sortOrder) => ({ id: taskId, sortOrder })));
    expect(vi.mocked(api.updateTask).mock.calls.map((call) => call[1].scheduledDate)).toEqual(day === DAY ? [] : [day]);
  });

  it("ignores a Task that isn't there", async () => {
    const { result } = await setup(week);
    act(() => result.current.moveTask(999, DAY, 0));
    expect(api.reorderTasks).not.toHaveBeenCalled();
  });
});
