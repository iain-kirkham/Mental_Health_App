import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import TaskDetailModal from "./TaskDetailModal";
import { timer } from "@/timer/timer";
import { TaskActionsProvider } from "@/tasks/taskActions";
import { fakeTaskActions, task as makeTask } from "@/tasks/testHarness";

// Loading these needs a sign-in, which this window otherwise does without.
vi.mock("@/hooks/useCategoryColors", () => ({ useCategoryColors: () => ({}), useSetCategoryColor: () => vi.fn() }));
vi.mock("@/hooks/useImportantCategories", () => ({ useImportantCategories: () => ["health"], useSetCategoryImportant: () => vi.fn() }));

const task = makeTask({ id: 1, title: "Write report" });

function renderModal(shown = task) {
  const actions = fakeTaskActions();
  render(
    <TaskActionsProvider value={actions}>
      <TaskDetailModal task={shown} open onOpenChange={() => {}} />
    </TaskActionsProvider>
  );
  return actions;
}
const stopButton = () => screen.queryByRole("button", { name: "Stop" });

afterEach(() => {
  act(() => timer.cancel());
  cleanup();
});

it("offers Stop while this Task's Stopwatch run is running or paused", () => {
  renderModal();
  expect(stopButton()).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Start stopwatch" }));
  expect(stopButton()).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  expect(stopButton()).not.toBeNull();

  fireEvent.click(stopButton()!);
  expect(stopButton()).toBeNull();
});

it("corrects the Actual minutes when the total is edited by hand", () => {
  const { correctActualMinutes } = renderModal();
  fireEvent.click(screen.getByRole("button", { name: "0m spent" }));
  fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "45" } });
  fireEvent.keyDown(screen.getByRole("spinbutton"), { key: "Enter" });
  expect(correctActualMinutes).toHaveBeenCalledWith(1, 45);
});

it("hides the Stopwatch controls during a Focus session", () => {
  renderModal();
  fireEvent.click(screen.getByRole("button", { name: "Start session" }));
  expect(screen.queryByRole("button", { name: "Pause" })).not.toBeNull();
  expect(stopButton()).toBeNull();
  expect(screen.queryByRole("button", { name: "Start stopwatch" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Cancel session" }));
  expect(screen.queryByRole("button", { name: "Start stopwatch" })).not.toBeNull();
});

it("offers a session as long as the planned time, already chosen", () => {
  renderModal(makeTask({ id: 1, plannedMinutes: 90 }));
  expect(screen.getByRole("button", { name: "90 min" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Start session" }));
  expect(screen.getByRole("timer").textContent).toBe("About 90 minutes left");
});

it("says why a Task counts as important, and lets the user overrule it", () => {
  const { updateTask } = renderModal(makeTask({ id: 1, category: "Health" }));
  const important = screen.getByRole("button", { name: "Important: #Health" });
  expect(important.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("button", { name: "Urgent" }).getAttribute("aria-pressed")).toBe("false");

  fireEvent.click(important);
  expect(updateTask).toHaveBeenCalledWith(1, { important: false });
});
