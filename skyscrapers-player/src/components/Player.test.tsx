// @vitest-environment happy-dom
import { Activity, StrictMode, act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import type { SkyscrapersEngine } from "../engine/types";
import type { Puzzle } from "../state/types";
import { Player } from "./Player";

// Lets React know that the updates below are wrapped in act().
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const SOLUTION_A = [
  [1, 2, 3],
  [2, 3, 1],
  [3, 1, 2],
];
const CLUES_A = {
  top: [3, 2, 1],
  bottom: [1, 2, 2],
  left: [3, 2, 1],
  right: [1, 2, 2],
};

// A fresh 3×3 puzzle object whose top-left cell is given.
function puzzleOf(solution: number[][], clues: Puzzle["clues"]): Puzzle {
  return {
    n: 3,
    board: solution.map((row, r) =>
      row.map((value, c) => ({
        value: r === 0 && c === 0 ? value : null,
        given: r === 0 && c === 0,
        candidates: new Set<number>(),
      })),
    ),
    clues,
  };
}

const engine: SkyscrapersEngine = {
  generatePuzzle: () => Promise.reject(new Error("not used")),
  requestHint: () => Promise.resolve(null),
  randomSeed: () => 0n,
};

let container: HTMLDivElement;
let root: Root;

function render(node: ReactNode) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(node));
}

function rerender(node: ReactNode) {
  act(() => root.render(node));
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function cells(): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>("div.cell-size.cursor-pointer"),
  );
}

function press(key: string, init: KeyboardEventInit = {}) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key, ...init }));
  });
}

function enter(r: number, c: number, value: number) {
  act(() => cells()[r * 3 + c].click());
  press(String(value));
}

// Enters every non-given cell of `solution`, except the ones `skip` matches.
function fill(
  solution: number[][],
  skip: (r: number, c: number) => boolean = () => false,
) {
  solution.forEach((row, r) =>
    row.forEach((value, c) => {
      if ((r === 0 && c === 0) || skip(r, c)) return;
      enter(r, c, value);
    }),
  );
}

function completed(): boolean {
  return container.textContent?.includes("Completed!") ?? false;
}

describe("onComplete", () => {
  it("is called once when the board is solved, not on mount", () => {
    let calls = 0;
    // A host that re-renders on completion, with a new function every time.
    function Host() {
      const [, setSolves] = useState(0);
      return (
        <Player
          puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
          solution={SOLUTION_A}
          engine={engine}
          onComplete={() => {
            calls++;
            setSolves((n) => n + 1);
          }}
        />
      );
    }
    render(
      <StrictMode>
        <Host />
      </StrictMode>,
    );
    expect(calls).toBe(0);
    fill(SOLUTION_A);
    expect(completed()).toBe(true);
    expect(calls).toBe(1);
  });

  it("is called again after an undo and a fresh completion", () => {
    let calls = 0;
    render(
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A}
        engine={engine}
        onComplete={() => calls++}
      />,
    );
    fill(SOLUTION_A);
    press("z", { ctrlKey: true });
    expect(completed()).toBe(false);
    press(String(SOLUTION_A[2][2]));
    expect(completed()).toBe(true);
    expect(calls).toBe(2);
  });

  it("calls the latest function it was given", () => {
    const calls: string[] = [];
    const puzzle = puzzleOf(SOLUTION_A, CLUES_A);
    const view = (name: string) => (
      <Player
        puzzle={puzzle}
        solution={SOLUTION_A}
        engine={engine}
        onComplete={() => calls.push(name)}
      />
    );
    render(view("first"));
    fill(SOLUTION_A, (r, c) => r === 2 && c === 2);
    rerender(view("second"));
    enter(2, 2, SOLUTION_A[2][2]);
    expect(calls).toEqual(["second"]);
  });

  it("is not called again when an <Activity> shows the player again", () => {
    let calls = 0;
    const puzzle = puzzleOf(SOLUTION_A, CLUES_A);
    const view = (mode: "visible" | "hidden") => (
      <StrictMode>
        <Activity mode={mode}>
          <Player
            puzzle={puzzle}
            solution={SOLUTION_A}
            engine={engine}
            onComplete={() => calls++}
          />
        </Activity>
      </StrictMode>
    );
    render(view("visible"));
    fill(SOLUTION_A);
    expect(calls).toBe(1);
    rerender(view("hidden"));
    rerender(view("visible"));
    rerender(view("hidden"));
    rerender(view("visible"));
    expect(completed()).toBe(true);
    expect(calls).toBe(1);
  });
});
