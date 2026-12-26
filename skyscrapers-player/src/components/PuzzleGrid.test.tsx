// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { BoardCell, Puzzle } from "../state/types";
import { PuzzleGrid } from "./PuzzleGrid";

// Lets React know that the updates below are wrapped in act().
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const n = 4;
const none = Array<null>(n).fill(null);

// The placed 3 rules out the 3 noted next to it, but not the one below that.
const values: Record<string, number> = { "0,0": 3, "2,2": 1 };
const memos: Record<string, number[]> = {
  "0,1": [2, 3],
  "1,1": [2, 3],
  "1,2": [2, 4],
};
const board: BoardCell[][] = Array.from({ length: n }, (_, r) =>
  Array.from({ length: n }, (_, c) => ({
    value: values[`${r},${c}`] ?? null,
    given: false,
    candidates: new Set(memos[`${r},${c}`]),
  })),
);
const puzzle: Puzzle = {
  n,
  board,
  clues: { top: none, bottom: none, left: none, right: none },
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

// Renders the board with 3 highlighted, and returns each cell's classes, row
// by row.
function render(selectedCell: [number, number] | null = null): string[][][] {
  act(() =>
    root.render(
      <PuzzleGrid
        puzzle={puzzle}
        board={board}
        selectedCell={selectedCell}
        highlightValue={3}
        errors={new Set()}
        completed={false}
        hint={null}
        onCellClick={() => {}}
      />,
    ),
  );
  const cells = container.querySelectorAll("div.cell-size.cursor-pointer");
  return board.map((row, r) =>
    row.map((_, c) => Array.from(cells[r * n + c].classList)),
  );
}

describe("PuzzleGrid", () => {
  it("shows where the highlighted digit is and where it can still go", () => {
    const cells = render();
    expect(cells[0][0]).toContain("bg-highlight");
    expect(cells[1][1]).toContain("bg-highlight-bg");
    // Ruled out by the placed 3, no 3 in the memo, and another digit.
    expect(cells[0][1]).toContain("bg-board-bg");
    expect(cells[1][2]).toContain("bg-board-bg");
    expect(cells[2][2]).toContain("bg-board-bg");
  });

  it.each<[string, number, number]>([
    ["a cell with the highlighted digit", 0, 0],
    ["a cell where it can still go", 1, 1],
    ["a plain cell", 2, 2],
  ])("marks a selection with a ring alone, on %s", (_, r, c) => {
    const before = render();
    const after = render([r, c]);

    expect(before[r][c]).not.toContain("inset-ring-selected-ring");
    expect(after[r][c]).toContain("inset-ring-selected-ring");
    // The cell keeps its fill, and no other cell changes.
    expect(after[r][c]).toEqual(expect.arrayContaining(before[r][c]));
    after[r][c] = before[r][c];
    expect(after).toEqual(before);
  });

  it("only shows the board without onCellClick", () => {
    act(() => root.render(<PuzzleGrid puzzle={puzzle} board={board} />));

    const cells = Array.from(
      container.querySelectorAll("div.cell-size.border"),
    );
    expect(cells).toHaveLength(n * n);
    expect(cells.slice(0, 2).map((cell) => cell.textContent)).toEqual([
      "3",
      "23",
    ]);
    // Nothing is selected, highlighted or wrong, and nothing looks clickable.
    for (const cell of cells) {
      expect(cell.classList).toContain("bg-board-bg");
      expect(cell.classList).not.toContain("inset-ring-selected-ring");
      expect(cell.classList).not.toContain("cursor-pointer");
    }
  });

  it("celebrates a finished board unless told not to", () => {
    const show = (celebrate?: boolean) => {
      act(() =>
        root.render(
          <PuzzleGrid
            puzzle={puzzle}
            board={board}
            completed
            celebrate={celebrate}
          />,
        ),
      );
      return container.querySelectorAll(".cell-rainbow").length;
    };
    expect(show()).toBe(n * n);
    expect(show(false)).toBe(0);
  });
});
