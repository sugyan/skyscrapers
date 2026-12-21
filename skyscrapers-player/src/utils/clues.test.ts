import { describe, it, expect } from "vitest";
import { cluesFromSolution, countVisible } from "./clues";

describe("countVisible", () => {
  it("counts each building taller than every one before it", () => {
    expect(countVisible([2, 1, 4, 3])).toBe(2); // 2, then 4
    expect(countVisible([1, 2, 3, 4])).toBe(4); // all of them
    expect(countVisible([4, 3, 2, 1])).toBe(1); // only the first
    expect(countVisible([3, 4, 1, 2])).toBe(2); // 3, then 4
  });
});

describe("cluesFromSolution", () => {
  it("counts from each side as skyscrapers-core does", () => {
    // The grid of the `clues_from_solution` test in
    // skyscrapers-core/src/clues.rs, with the clues it expects. They differ
    // between opposite sides, and between rows and columns.
    const solution = [
      [2, 1, 4, 3],
      [3, 4, 1, 2],
      [4, 3, 2, 1],
      [1, 2, 3, 4],
    ];
    expect(cluesFromSolution(solution)).toEqual({
      top: [3, 2, 1, 2],
      bottom: [2, 3, 2, 1],
      left: [2, 2, 1, 4],
      right: [2, 2, 4, 1],
    });
  });
});
