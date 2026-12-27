import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import FocusQueueOverlay from "@/components/today/FocusQueueOverlay";
import NewTaskModal from "@/components/today/NewTaskModal";
import TaskCard from "@/components/today/TaskCard";
import TaskDetailModal from "@/components/today/TaskDetailModal";
import { NOT_BOXED } from "@/lib/time-box";
import TimelineGrid from "@/components/today/TimelineGrid";
import { TaskActionsProvider } from "./taskActions";
import { DAY, fakeTaskActions, task } from "./testHarness";

// Loading these needs a sign-in, which these screens otherwise do without.
vi.mock("@/hooks/useCategoryColors", () => ({ useCategoryColors: () => ({}), useSetCategoryColor: () => vi.fn() }));
vi.mock("@/hooks/useImportantCategories", () => ({ useImportantCategories: () => ["health"], useSetCategoryImportant: () => vi.fn() }));

const subtask = { id: 5, taskId: 1, title: "Outline", completed: false, sortOrder: 0, plannedMinutes: null };
const report = task({ id: 1, title: "Write report", subtasks: [subtask] });

function show(element: React.ReactElement) {
  const actions = fakeTaskActions();
  render(<TaskActionsProvider value={actions}>{element}</TaskActionsProvider>);
  return actions;
}
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("a Task card completes, opens and changes the subtasks of its Task", () => {
  const actions = show(<TaskCard task={report} />);
  const [taskBox, subtaskBox] = screen.getAllByRole("checkbox");
  fireEvent.click(subtaskBox);
  expect(actions.updateSubtask).toHaveBeenCalledWith(1, 5, { completed: true });
  fireEvent.click(taskBox);
  expect(actions.setTaskCompletion).toHaveBeenCalledWith(1, true);
  click("Add subtask");
  fireEvent.change(screen.getByPlaceholderText("Subtask title"), { target: { value: "Proofread" } });
  fireEvent.submit(screen.getByPlaceholderText("Subtask title"));
  expect(actions.addSubtask).toHaveBeenCalledWith(1, "Proofread");

  expect(actions.openDetail).not.toHaveBeenCalled(); // none of those also open the Task
  fireEvent.click(screen.getByText("Write report"));
  expect(actions.openDetail).toHaveBeenCalledWith(report);
});

it("the Task details edit the Task and its subtasks, and close after deleting it", () => {
  const onOpenChange = vi.fn();
  const actions = show(<TaskDetailModal task={report} open onOpenChange={onOpenChange} />);
  const title = screen.getByLabelText("Task title");
  fireEvent.change(title, { target: { value: "Send report" } });
  fireEvent.blur(title);
  expect(actions.updateTask).toHaveBeenCalledWith(1, { title: "Send report" });
  const [taskBox, subtaskBox] = screen.getAllByRole("checkbox");
  fireEvent.click(taskBox);
  expect(actions.setTaskCompletion).toHaveBeenCalledWith(1, true);
  fireEvent.click(subtaskBox);
  expect(actions.updateSubtask).toHaveBeenCalledWith(1, 5, { completed: true });
  click("Delete subtask");
  expect(actions.removeSubtask).toHaveBeenCalledWith(1, 5);
  click("Focus mode");
  expect(actions.openFocus).toHaveBeenCalledWith(report);

  expect(onOpenChange).not.toHaveBeenCalled();
  click("Delete");
  expect(actions.removeTask).toHaveBeenCalledWith(1);
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

it("Focus mode saves notes and subtasks, and marks the Task done", () => {
  vi.useFakeTimers();
  const actions = show(<FocusQueueOverlay open tasks={[report]} onOpenChange={() => {}} />);
  fireEvent.change(screen.getByLabelText("Notes"), { target: { value: "Ask Sam" } });
  vi.advanceTimersByTime(1_000);
  expect(actions.updateTask).toHaveBeenCalledWith(1, { description: "Ask Sam" });
  fireEvent.click(screen.getByRole("checkbox", { name: "Outline" }));
  expect(actions.updateSubtask).toHaveBeenCalledWith(1, 5, { completed: true });
  click("Mark done");
  expect(actions.setTaskCompletion).toHaveBeenCalledWith(1, true);
});

it("the timeline opens a Task, or takes it off the timeline", () => {
  const boxed = task({ id: 2, title: "Call", startTime: `${DAY}T10:00:00`, endTime: `${DAY}T11:00:00` });
  const actions = show(<TimelineGrid date={new Date(`${DAY}T12:00:00`)} tasks={[boxed]} />);
  click("Remove from schedule");
  expect(actions.updateTask).toHaveBeenCalledWith(2, NOT_BOXED);
  expect(actions.openDetail).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Call"));
  expect(actions.openDetail).toHaveBeenCalledWith(boxed);
});

it("the new Task dialog adds a Task to its day", () => {
  const actions = show(<NewTaskModal dateKey={DAY} onOpenChange={() => {}} />);
  const title = screen.getByLabelText("Task title");
  fireEvent.change(title, { target: { value: "Water plants" } });
  const next = screen.getByLabelText("Add subtask");
  for (const value of ["Fill the can", "Changed my mind", "Kitchen"]) {
    fireEvent.change(next, { target: { value } });
    fireEvent.keyDown(next, { key: "Enter" });
  }
  expect(actions.addTask).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText("Remove subtask 2"));
  fireEvent.change(next, { target: { value: "Typed but not entered" } });
  fireEvent.submit(title);
  expect(actions.addTask).toHaveBeenCalledWith(DAY, "Water plants", {
    description: null, category: null, plannedMinutes: null, dueDate: null, important: null, urgent: null,
    subtasks: ["Fill the can", "Kitchen", "Typed but not entered"],
  });
});
