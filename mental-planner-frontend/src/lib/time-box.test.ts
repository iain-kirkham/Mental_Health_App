import { describe, expect, it } from "vitest";
import { HOUR_HEIGHT, layoutOf, offsetOf, placeAt, replan, stretchBy } from "./time-box";

const DAY = new Date(2026, 11, 24, 13, 37);
const at = (hours: number, minutes = 0) => new Date(2026, 11, 24, hours, minutes).toISOString();
const unboxed = { startTime: null, endTime: null, plannedMinutes: null };
const boxed = (startTime: string, endTime: string, plannedMinutes: number | null) => ({ startTime, endTime, plannedMinutes });
const hours = (count: number) => count * HOUR_HEIGHT;

describe("placeAt", () => {
  it("gives a Task without a planned time a half-hour box, and plans it as that", () => {
    const changes = { startTime: at(9), endTime: at(9, 30), plannedMinutes: 30 };
    expect(placeAt(unboxed, hours(3), DAY)).toEqual(changes);
    expect(placeAt({ ...unboxed, plannedMinutes: 0 }, hours(3), DAY)).toEqual(changes);
  });

  it("uses the planned time, on the nearest quarter of an hour", () => {
    expect(placeAt({ ...unboxed, plannedMinutes: 50 }, hours(3.1), DAY)).toEqual({
      startTime: at(9), endTime: at(9, 50), plannedMinutes: 50,
    });
    expect(placeAt({ ...unboxed, plannedMinutes: 50 }, hours(3.2), DAY).startTime).toBe(at(9, 15));
  });

  it("moves a box without changing its length or the planned time", () => {
    expect(placeAt(boxed(at(9), at(10, 30), 90), hours(8), DAY)).toEqual({ startTime: at(14), endTime: at(15, 30) });
  });

  it("stays on the grid", () => {
    expect(placeAt({ ...unboxed, plannedMinutes: 60 }, -100, DAY).startTime).toBe(at(6));
    expect(placeAt({ ...unboxed, plannedMinutes: 60 }, hours(20), DAY).startTime).toBe(at(21));
    expect(placeAt({ ...unboxed, plannedMinutes: 20 * 60 }, hours(5), DAY).startTime).toBe(at(6));
  });
});

describe("stretchBy", () => {
  it("changes the end and the planned time together", () => {
    expect(stretchBy(boxed(at(9), at(10), 60), hours(0.5))).toEqual({ endTime: at(10, 30), plannedMinutes: 90 });
    expect(stretchBy(boxed(at(9), at(10), 60), hours(-0.5))).toEqual({ endTime: at(9, 30), plannedMinutes: 30 });
  });

  it("never gets shorter than a quarter of an hour or longer than the grid", () => {
    expect(stretchBy(boxed(at(9), at(10), 60), hours(-5))).toEqual({ endTime: at(9, 15), plannedMinutes: 15 });
    expect(stretchBy(boxed(at(20), at(21), 60), hours(5))).toEqual({ endTime: at(22), plannedMinutes: 120 });
  });

  it("changes nothing for a tiny drag or a Task without a box", () => {
    expect(stretchBy(boxed(at(9), at(10), 60), 6)).toBeNull();
    expect(stretchBy(unboxed, hours(1))).toBeNull();
  });
});

describe("replan", () => {
  it("only changes the planned time of a Task without a box", () => {
    expect(replan(unboxed, 45)).toEqual({ plannedMinutes: 45 });
  });

  it("resizes the box to match", () => {
    expect(replan(boxed(at(9), at(10), 60), 45)).toEqual({ plannedMinutes: 45, endTime: at(9, 45) });
  });

  it("keeps the box visible when the planned time is cleared", () => {
    const task = boxed(at(9), at(10), 60);
    const changes = replan(task, 0);
    expect(changes).toEqual({ plannedMinutes: 0, endTime: at(9, 15) });
    expect(layoutOf({ ...task, ...changes })).not.toBeNull();
  });
});

describe("layoutOf", () => {
  it("draws a box at its time of day", () => {
    expect(layoutOf(boxed(at(9), at(10, 30), 90))).toEqual({ top: hours(3), height: hours(1.5) });
    expect(layoutOf(unboxed)).toBeNull();
  });

  it("cuts a box off at the edges of the grid", () => {
    expect(layoutOf(boxed(at(5), at(7), 120))).toEqual({ top: 0, height: hours(1) });
    expect(layoutOf(boxed(at(4), at(5), 60))).toBeNull();
  });

  it("still draws a box that runs past midnight", () => {
    const task = boxed(at(21), at(22), 60);
    expect(layoutOf({ ...task, ...replan(task, 240) })).toEqual({ top: hours(15), height: hours(1) });
  });
});

it("finds a time of day on the grid", () => {
  expect(offsetOf(new Date(2026, 11, 24, 12))).toBe(hours(6));
  expect(offsetOf(new Date(2026, 11, 24, 5, 59))).toBeNull();
  expect(offsetOf(new Date(2026, 11, 24, 22, 1))).toBeNull();
});
