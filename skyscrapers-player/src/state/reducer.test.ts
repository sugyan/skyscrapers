import { describe, it, expect } from "vitest";
import { createInitialState, gameReducer } from "./reducer";
import type { GameState, Puzzle } from "./types";

// A 3×3 puzzle whose top-left cell is given. The clues come from SOLUTION.
const SOLUTION = [
  [1, 2, 3],
  [2, 3, 1],
  [3, 1, 2],
];

// Another Latin square with the same given. It has no duplicates, but its
// first row shows two buildings from the left where the clue says three.
const WRONG = [
  [1, 3, 2],
  [3, 2, 1],
  [2, 1, 3],
];

const PUZZLE: Puzzle = {
  n: 3,
  board: SOLUTION.map((row, r) =>
    row.map((value, c) => ({
      value: r === 0 && c === 0 ? value : null,
      given: r === 0 && c === 0,
      candidates: new Set<number>(),
    })),
  ),
  clues: {
    top: [3, 2, 1],
    bottom: [1, 2, 2],
    left: [3, 2, 1],
    right: [1, 2, 2],
  },
};

function fill(state: GameState, values: number[][]): GameState {
  let next = state;
  values.forEach((row, r) =>
    row.forEach((value, c) => {
      if (next.board[r][c].given) return;
      next = gameReducer(next, { type: "SELECT_CELL", row: r, col: c });
      next = gameReducer(next, { type: "SET_VALUE", value });
    }),
  );
  return next;
}

describe("completed", () => {
  it("is false for a new puzzle", () => {
    expect(createInitialState(PUZZLE, SOLUTION).completed).toBe(false);
  });

  it("is true once every cell matches the solution", () => {
    const state = fill(createInitialState(PUZZLE, SOLUTION), SOLUTION);
    expect(state.completed).toBe(true);
  });

  it("stays false for a full board with no duplicates that breaks a clue", () => {
    const state = fill(createInitialState(PUZZLE, SOLUTION), WRONG);
    expect(state.errors.size).toBe(0);
    expect(state.completed).toBe(false);
  });

  it("is false again after undoing the last value", () => {
    const state = fill(createInitialState(PUZZLE, SOLUTION), SOLUTION);
    expect(gameReducer(state, { type: "UNDO" }).completed).toBe(false);
  });

  it("is true when a hint places the last value", () => {
    const almost = fill(
      createInitialState(PUZZLE, SOLUTION),
      SOLUTION.map((row, r) => (r === 2 ? row.slice(0, 2) : row)),
    );
    expect(almost.completed).toBe(false);
    const state = gameReducer(almost, {
      type: "APPLY_HINT",
      actions: [{ kind: "place", row: 2, col: 2, value: 2 }],
    });
    expect(state.completed).toBe(true);
  });
});
