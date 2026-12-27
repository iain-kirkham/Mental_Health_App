import { dehydrate } from "@tanstack/react-query";
import { act, cleanup, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DAY, openPlanner, task } from "@/tasks/testHarness";
import type { TaskResponseDTO } from "@/types";

vi.mock("@/lib/tasks-api", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/tasks-api")>();
  return Object.fromEntries(Object.keys(original).map((name) => [name, vi.fn()]));
});
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@clerk/nextjs", () => {
  const auth = { getToken: async () => "token", userId: "user_1" };
  return { useAuth: () => auth };
});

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

/** In a week that openPlanner does not load. */
const LATER = "2027-01-04";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("a Task the server hasn't confirmed yet", () => {
  it("is shown, but its temporary id is never part of the saved cache", async () => {
    const { api, result, queryClient, titles } = await openPlanner([]);
    const created = heldReply<TaskResponseDTO>();
    api.createTask.mockReturnValue(created.promise);

    act(() => result.current.addTask(DAY, "New"));
    await waitFor(() => expect(titles()).toEqual(["New"]));
    expect(JSON.stringify(dehydrate(queryClient).queries)).not.toContain("New");

    await act(async () => created.reply(task({ id: 7, title: "New" })));
    await waitFor(() => expect(result.current.tasks.map((t) => t.id)).toEqual([7]));
    expect(JSON.stringify(dehydrate(queryClient).queries)).toContain('"id":7');
  });

  it("can be edited, and the edit is sent with the real id", async () => {
    const { api, result, titles } = await openPlanner([]);
    const created = heldReply<TaskResponseDTO>();
    const updated = heldReply<TaskResponseDTO>();
    api.createTask.mockReturnValue(created.promise);
    api.updateTask.mockReturnValue(updated.promise);

    act(() => result.current.addTask(DAY, "New"));
    await waitFor(() => expect(titles()).toEqual(["New"]));
    act(() => result.current.updateTask(result.current.tasks[0].id, { title: "Renamed" }));
    await waitFor(() => expect(titles()).toEqual(["Renamed"]));

    await act(async () => created.reply(task({ id: 7, title: "New" })));
    await waitFor(() => expect(api.updateTask).toHaveBeenCalled());
    expect(api.updateTask.mock.calls[0][0]).toBe(7);
    expect(titles()).toEqual(["Renamed"]);
  });

  it.each([
    ["is", DAY],
    ["isn't", LATER],
  ])("is added with its Subtasks in order when its day %s loaded", async (_, day) => {
    const { api, result } = await openPlanner([]);
    api.createTask.mockImplementation(async (request) => task({ id: 7, ...request }));
    api.createSubtask.mockImplementation(async (taskId, request) => ({ ...request, taskId, id: 20 + request.sortOrder }));

    act(() => result.current.addTask(day, "New", { subtasks: ["First", " ", "Second "] }));

    const { changeQueue } = await import("@/tasks/changeQueue");
    await waitFor(() => expect(changeQueue.pending()).toEqual([]));
    expect(api.createSubtask.mock.calls.map(([taskId, { title, sortOrder }]) => [taskId, title, sortOrder])).toEqual([
      [7, "First", 0],
      [7, "Second", 1],
    ]);
  });

  it("takes its Subtasks with it if it can't be added", async () => {
    const { api, result, titles } = await openPlanner([]);
    api.createTask.mockRejectedValue(new Error("nope"));

    act(() => result.current.addTask(DAY, "New", { subtasks: ["First", "Second"] }));

    const { changeQueue } = await import("@/tasks/changeQueue");
    await waitFor(() => expect(changeQueue.pending()).toEqual([]));
    expect(titles()).toEqual([]);
    expect(api.createSubtask).not.toHaveBeenCalled();
    const { toast } = await import("sonner");
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("disappears with a single message if it can't be added, along with edits to it", async () => {
    const { api, result, titles } = await openPlanner([]);
    const created = heldReply<TaskResponseDTO>();
    api.createTask.mockReturnValue(created.promise);

    act(() => result.current.addTask(DAY, "New"));
    await waitFor(() => expect(titles()).toEqual(["New"]));
    act(() => result.current.updateTask(result.current.tasks[0].id, { title: "Renamed" }));
    await act(async () => created.fail(new Error("nope")));

    await waitFor(() => expect(titles()).toEqual([]));
    await act(async () => {});
    expect(api.updateTask).not.toHaveBeenCalled();
    const { toast } = await import("sonner");
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});

describe("a change that fails", () => {
  it("is undone on its own, keeping other changes", async () => {
    const { api, result, titles } = await openPlanner([task({ id: 1, sortOrder: 0 }), task({ id: 2, sortOrder: 1 })]);
    const first = heldReply<TaskResponseDTO>();
    api.updateTask.mockReturnValueOnce(first.promise).mockReturnValue(new Promise(() => {}));

    act(() => result.current.updateTask(1, { title: "Fails" }));
    act(() => result.current.updateTask(2, { title: "Kept" }));
    await waitFor(() => expect(titles()).toEqual(["Fails", "Kept"]));

    await act(async () => first.fail(new Error("nope")));
    await waitFor(() => expect(titles()).toEqual(["Task 1", "Kept"]));
  });

  it("is not sent along with the next change to the same Task", async () => {
    const { api, result } = await openPlanner([task({ id: 1 })]);
    const first = heldReply<TaskResponseDTO>();
    api.updateTask.mockReturnValueOnce(first.promise).mockReturnValue(new Promise(() => {}));

    act(() => result.current.updateTask(1, { title: "Fails" }));
    act(() => result.current.updateTask(1, { category: "kept" }));
    await act(async () => first.fail(new Error("nope")));

    await waitFor(() => expect(api.updateTask).toHaveBeenCalledTimes(2));
    expect(api.updateTask.mock.calls[1][1]).toMatchObject({ title: "Task 1", category: "kept" });
  });
});

it("keeps showing an unsaved change when Tasks are reloaded", async () => {
  const { api, result, queryClient, titles } = await openPlanner([task({ id: 1 })]);
  api.updateTask.mockReturnValue(new Promise(() => {}));
  act(() => result.current.updateTask(1, { title: "Unsaved" }));
  await waitFor(() => expect(titles()).toEqual(["Unsaved"]));

  api.getTasksForDateRange.mockResolvedValue([task({ id: 1, plannedMinutes: 30 })]);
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
    const { api, result } = await openPlanner(week);
    api.updateTask.mockImplementation(async (taskId, changes) => task({ id: taskId, ...changes }));
    api.reorderTasks.mockReturnValue(new Promise(() => {}));

    act(() => result.current.moveTask(id, day, index));

    await waitFor(() => expect(column(result.current.tasks, day)).toEqual(expected));
    await waitFor(() => expect(api.reorderTasks).toHaveBeenCalled());
    expect(api.reorderTasks.mock.calls[0][0]).toEqual(expected.map((taskId, sortOrder) => ({ id: taskId, sortOrder })));
    expect(api.updateTask.mock.calls.map((call) => call[1].scheduledDate)).toEqual(day === DAY ? [] : [day]);
  });

  it("ignores a Task that isn't there", async () => {
    const { api, result } = await openPlanner(week);
    act(() => result.current.moveTask(999, DAY, 0));
    expect(api.reorderTasks).not.toHaveBeenCalled();
  });
});

describe("a day outside the loaded week", () => {
  // Tasks this page can't see, as they'd be if added or arranged while that week was open.
  const alreadyThere = [0, 1, 40];

  it("gets a moved Task at its end", async () => {
    const { api, result } = await openPlanner([task({ id: 1 })]);
    api.updateTask.mockImplementation(async (id, changes) => task({ id, ...changes }));
    api.reorderTasks.mockResolvedValue([]);
    act(() => result.current.moveTask(1, LATER));
    await waitFor(() => expect(result.current.tasks).toEqual([]));
    await waitFor(() => expect(api.updateTask).toHaveBeenCalled());
    const { scheduledDate, sortOrder } = api.updateTask.mock.calls[0][1];
    expect(scheduledDate).toBe(LATER);
    expect(sortOrder).toBeGreaterThan(Math.max(...alreadyThere));
    expect(api.reorderTasks).not.toHaveBeenCalled();
  });

  it("gets a new Task at its end, in a position the backend can store", async () => {
    const { api, result } = await openPlanner([]);
    api.createTask.mockImplementation(async (request) => task({ id: 7, ...request }));
    act(() => {
      result.current.addTask(LATER, "New");
      result.current.addTask(LATER, "Straight after");
    });
    await waitFor(() => expect(api.createTask).toHaveBeenCalledTimes(2));
    const { sortOrder } = api.createTask.mock.calls[0][0];
    expect(sortOrder).toBeGreaterThan(Math.max(...alreadyThere));
    expect(api.createTask.mock.calls[1][0].sortOrder).toBeGreaterThan(sortOrder);
    expect(Number.isInteger(sortOrder) && sortOrder < 2 ** 31 - 1).toBe(true);
  });
});

describe("changes that couldn't be sent before the page was closed", () => {
  const offline = new TypeError("Failed to fetch");

  it("are shown and saved the next time it is opened", async () => {
    const before = await openPlanner([]);
    before.api.createTask.mockRejectedValue(offline);
    before.api.getTasksForDate.mockRejectedValue(offline);
    act(() => before.result.current.addTask(DAY, "Made offline"));
    act(() => before.result.current.updateTask(before.result.current.tasks[0].id, { title: "Renamed offline" }));
    await waitFor(() => expect(before.api.createTask).toHaveBeenCalled());
    before.close();

    const lookup = heldReply<TaskResponseDTO[]>();
    const { api, result, titles } = await openPlanner([], (api) => {
      api.getTasksForDate.mockReturnValue(lookup.promise);
      api.createTask.mockResolvedValue(task({ id: 7, title: "Made offline" }));
      api.updateTask.mockImplementation(async (id, changes) => task({ id, ...changes }));
    });
    const { changeQueue } = await import("@/tasks/changeQueue");
    expect(titles()).toEqual(["Renamed offline"]);
    await act(async () => lookup.reply([]));

    await waitFor(() => expect(api.updateTask).toHaveBeenCalled());
    expect(api.updateTask.mock.calls[0][0]).toBe(7);
    await waitFor(() => expect(changeQueue.pending()).toEqual([]));
    expect(result.current.tasks).toMatchObject([{ id: 7, title: "Renamed offline" }]);
  });

  it("don't add a Task twice if it had arrived and only the reply was lost", async () => {
    const before = await openPlanner([]);
    before.api.createTask.mockRejectedValue(offline);
    before.api.getTasksForDate.mockRejectedValue(offline);
    act(() => before.result.current.addTask(DAY, "Arrived"));
    await waitFor(() => expect(before.api.createTask).toHaveBeenCalled());
    await act(async () => {});
    before.close();

    const { api, result } = await openPlanner([], (api) =>
      api.getTasksForDate.mockResolvedValue([task({ id: 6, title: "Other" }), task({ id: 7, title: "Arrived" })])
    );

    await waitFor(() => expect(result.current.tasks.map((t) => t.id)).toEqual([7]));
    expect(api.createTask).toHaveBeenCalledTimes(1); // only the first page's attempt
  });
});

it("doesn't undo what another device changed while a change was waiting", async () => {
  const { api, result } = await openPlanner([task({ id: 1, category: "old" })]);
  api.getTaskById.mockResolvedValue(task({ id: 1, category: "changed elsewhere" }));
  api.updateTask.mockReturnValue(new Promise(() => {}));
  act(() => result.current.updateTask(1, { title: "Mine" }));
  await waitFor(() => expect(api.updateTask).toHaveBeenCalled());
  expect(api.updateTask.mock.calls[0][1]).toMatchObject({ title: "Mine", category: "changed elsewhere" });
});

describe("Actual minutes", () => {
  it("are corrected without sending the rest of the Task", async () => {
    const { api, result } = await openPlanner([task({ id: 1, actualMinutes: 10 })]);
    api.updateActualMinutes.mockReturnValue(new Promise(() => {}));
    act(() => result.current.correctActualMinutes(1, 45));
    expect(result.current.tasks[0].actualMinutes).toBe(45);
    await waitFor(() => expect(api.updateActualMinutes).toHaveBeenCalledWith(1, 45, expect.any(Function)));
    expect(api.updateTask).not.toHaveBeenCalled();
  });

  it("go back to the old total if the correction is refused", async () => {
    const { api, result } = await openPlanner([task({ id: 1, actualMinutes: 10 })]);
    api.updateActualMinutes.mockRejectedValue(new Error("nope"));
    act(() => result.current.correctActualMinutes(1, 45));
    await waitFor(() => expect(result.current.tasks[0].actualMinutes).toBe(10));
  });
});

describe("the timer", () => {
  it("is told when a Task is completed, but not when it is reopened", async () => {
    const { result, timer } = await openPlanner([task({ id: 1 })]);
    const taskCompleted = vi.spyOn(timer, "taskCompleted");
    act(() => result.current.setTaskCompletion(1, false));
    expect(taskCompleted).not.toHaveBeenCalled();
    act(() => result.current.setTaskCompletion(1, true));
    expect(taskCompleted).toHaveBeenCalledWith(1);
  });

  it("is told about a delete only once it succeeds", async () => {
    const { api, result, timer, titles } = await openPlanner([task({ id: 1 })]);
    const taskDeleted = vi.spyOn(timer, "taskDeleted");
    api.deleteTask.mockRejectedValueOnce(new Error("nope")).mockResolvedValueOnce();
    act(() => result.current.removeTask(1));
    await waitFor(() => expect(titles()).toEqual(["Task 1"]));
    expect(taskDeleted).not.toHaveBeenCalled();

    act(() => result.current.removeTask(1));
    await waitFor(() => expect(taskDeleted).toHaveBeenCalledWith(1, expect.any(Number)));
  });

  it("keeps timing a Task when its temporary id is replaced", async () => {
    const { api, result, timer } = await openPlanner([]);
    const { useTimerState } = await import("@/timer/timer");
    const created = heldReply<TaskResponseDTO>();
    api.createTask.mockReturnValue(created.promise);
    act(() => result.current.addTask(DAY, "New"));
    act(() => timer.startStopwatch(result.current.tasks[0].id));
    await act(async () => created.reply(task({ id: 7, title: "New" })));
    await waitFor(() => expect(useTimerState.getState().run?.taskId).toBe(7));
  });
});
