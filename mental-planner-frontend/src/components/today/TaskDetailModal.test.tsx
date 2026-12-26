import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import TaskDetailModal from "./TaskDetailModal";
import { timer } from "@/timer/timer";
import { TaskActionsProvider } from "@/tasks/taskActions";
import { fakeTaskActions, task as makeTask } from "@/tasks/testHarness";

const task = makeTask({ id: 1, title: "Write report" });

function renderModal() {
  const actions = fakeTaskActions();
  render(
    <TaskActionsProvider value={actions}>
      <TaskDetailModal task={task} open onOpenChange={() => {}} />
    </TaskActionsProvider>
  );
  return actions;
}
const stopButton = () => screen.queryByRole("button", { name: "Stop timer" });

afterEach(() => {
  act(() => timer.cancel());
  cleanup();
});

it("offers Stop while this Task's Stopwatch run is running or paused", () => {
  renderModal();
  expect(stopButton()).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Start timer" }));
  expect(stopButton()).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Pause timer" }));
  expect(stopButton()).not.toBeNull();

  fireEvent.click(stopButton()!);
  expect(stopButton()).toBeNull();
});

it("corrects the Actual minutes when the total is edited by hand", () => {
  const { correctActualMinutes } = renderModal();
  fireEvent.click(screen.getAllByRole("button", { name: "0:00" })[0]); // Actual comes before Planned
  fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "45" } });
  fireEvent.keyDown(screen.getByRole("spinbutton"), { key: "Enter" });
  expect(correctActualMinutes).toHaveBeenCalledWith(1, 45);
});

it("doesn't offer Stop during a Focus session", () => {
  renderModal();
  fireEvent.click(screen.getByRole("button", { name: "Start focus session" }));
  expect(screen.queryByRole("button", { name: "Pause focus session" })).not.toBeNull();
  expect(stopButton()).toBeNull();
});
