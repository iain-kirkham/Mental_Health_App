import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import TaskDetailModal from "./TaskDetailModal";
import { timer } from "@/timer/timer";
import type { TaskResponseDTO } from "@/types";

vi.mock("@/hooks/useTaskTimeEntries", () => ({ default: () => ({ entries: [], isLoading: false }) }));

const task: TaskResponseDTO = {
  id: 1, title: "Write report", description: null, scheduledDate: "2026-12-24", startTime: null, endTime: null,
  completed: false, sortOrder: 0, plannedMinutes: null, actualMinutes: 0, category: null, archived: false,
  priority: "NORMAL", subtasks: [],
};

function renderModal(onCorrectActualMinutes: (id: number, minutes: number) => void = () => {}) {
  const noop = () => {};
  render(
    <TaskDetailModal
      task={task} open onOpenChange={noop} onUpdate={noop} onMoveDay={noop} onDelete={noop} onToggleComplete={noop}
      onCorrectActualMinutes={onCorrectActualMinutes}
      onAddSubtask={noop} onToggleSubtask={noop} onDeleteSubtask={noop} onUpdateSubtask={noop}
    />
  );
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
  const onCorrect = vi.fn();
  renderModal(onCorrect);
  fireEvent.click(screen.getAllByRole("button", { name: "0:00" })[0]); // Actual comes before Planned
  fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "45" } });
  fireEvent.keyDown(screen.getByRole("spinbutton"), { key: "Enter" });
  expect(onCorrect).toHaveBeenCalledWith(1, 45);
});

it("doesn't offer Stop during a Focus session", () => {
  renderModal();
  fireEvent.click(screen.getByRole("button", { name: "Start focus session" }));
  expect(screen.queryByRole("button", { name: "Pause focus session" })).not.toBeNull();
  expect(stopButton()).toBeNull();
});
