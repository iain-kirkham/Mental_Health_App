import { expect, it } from "vitest";
import { describeDueDate, flipAnswer, sortTask, type Sortable } from "./task-sorting";

const TODAY = "2026-12-30";
const plain: Sortable = { category: null, dueDate: null, important: null, urgent: null };
const sort = (task: Partial<Sortable>) => sortTask({ ...plain, ...task }, ["health"], TODAY);
const flip = (which: "important" | "urgent", task: Partial<Sortable>) =>
  flipAnswer(which, { ...plain, ...task }, ["health"], TODAY);

it("counts a Task as important when its category is, however that is written", () => {
  expect(sort({ category: " Health " }).important).toEqual({ value: true, reason: "#Health" });
  expect(sort({ category: "work" }).important).toEqual({ value: false, reason: null });
  expect(sort({}).important.value).toBe(false);
});

it("counts a Task as urgent from two days before it is due, across a new year", () => {
  expect(sort({ dueDate: "2027-01-02" }).urgent).toEqual({ value: false, reason: null });
  expect(sort({ dueDate: "2027-01-01" }).urgent.value).toBe(true);
  expect(sort({ dueDate: "2026-12-31" }).urgent.reason).toBe("due tomorrow");
  expect(sort({ dueDate: "2026-12-01" }).urgent.reason).toBe("overdue");
});

it("always prefers the user's own answer", () => {
  expect(sort({ category: "health", important: false }).important).toEqual({ value: false, reason: "your choice" });
  expect(sort({ urgent: true }).urgent).toEqual({ value: true, reason: "your choice" });
});

it("sorts a Task cached before it had these fields", () => {
  expect(sortTask({ category: "health" } as Sortable, ["health"], TODAY)).toMatchObject({
    important: { value: true },
    urgent: { value: false },
  });
});

it("goes back to working it out when the user agrees with the app again", () => {
  expect(flip("urgent", {})).toEqual({ urgent: true });
  expect(flip("urgent", { urgent: true })).toEqual({ urgent: null });
  expect(flip("important", { category: "health" })).toEqual({ important: false });
  expect(flip("important", { category: "health", important: false })).toEqual({ important: null });
});

it("describes due dates in words when they are close", () => {
  expect(describeDueDate(TODAY, TODAY)).toBe("Due today");
  expect(describeDueDate("2027-01-04", TODAY)).toBe("Due Mon 4 Jan");
});
