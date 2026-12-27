import { describe, expect, it } from "vitest";
import { moveIndex, nearestSlot, slotOf } from "./reorder";

describe("moveIndex", () => {
  it("moves an item forward and backward", () => {
    expect(moveIndex(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveIndex(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });

  it("keeps the list when nothing moves", () => {
    const items = ["a", "b"];
    expect(moveIndex(items, 1, 1)).toBe(items);
    expect(moveIndex(items, 5, 0)).toBe(items);
  });
});

describe("slotOf", () => {
  it("slides the cards between the start and the target", () => {
    expect([0, 1, 2, 3].map((i) => slotOf(i, 0, 2))).toEqual([2, 0, 1, 3]);
    expect([0, 1, 2, 3].map((i) => slotOf(i, 3, 1))).toEqual([0, 2, 3, 1]);
  });
});

describe("nearestSlot", () => {
  it("picks the closest center in a grid", () => {
    const centers = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 0, y: 100 },
    ];
    expect(nearestSlot(centers, 90, 10)).toBe(1);
    expect(nearestSlot(centers, 10, 80)).toBe(2);
  });
});
