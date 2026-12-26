// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import type { SkyscrapersEngine } from "../engine/types";
import { PuzzleApp, type PuzzleAppProps } from "./PuzzleApp";

// Lets React know that the updates below are wrapped in act().
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// An engine whose only puzzle has every cell but the last given.
const SOLUTION = [
  [1, 2, 3],
  [2, 3, 1],
  [3, 1, 2],
];
const engine: SkyscrapersEngine = {
  generatePuzzle: () =>
    Promise.resolve({
      puzzle: {
        n: 3,
        board: SOLUTION.map((row, r) =>
          row.map((value, c) => {
            const given = r !== 2 || c !== 2;
            return {
              value: given ? value : null,
              given,
              candidates: new Set<number>(),
            };
          }),
        ),
        clues: {
          top: [null, null, null],
          bottom: [null, null, null],
          left: [null, null, null],
          right: [null, null, null],
        },
      },
      solution: SOLUTION,
      difficulty: "easy",
    }),
  requestHint: () => Promise.resolve(null),
  randomSeed: () => 0n,
};

let container: HTMLDivElement;
let root: Root;

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

// Opens the engine's puzzle, and enters the last cell.
async function complete(props: Partial<PuzzleAppProps>) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () =>
    root.render(
      <PuzzleApp
        engine={engine}
        initialRequest={{ n: 3, seed: 1n }}
        {...props}
      />,
    ),
  );
  const cells = container.querySelectorAll<HTMLElement>(
    "div.cell-size.cursor-pointer",
  );
  act(() => cells[8].click());
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "2" }));
  });
}

describe("PuzzleApp", () => {
  it("tells the host of a completion, and celebrates it unless told not to", async () => {
    let completions = 0;
    const onComplete = () => completions++;

    await complete({ onComplete });
    expect(completions).toBe(1);
    expect(container.querySelectorAll(".cell-rainbow")).toHaveLength(9);

    act(() => root.unmount());
    container.remove();
    await complete({ onComplete, celebrate: false });
    expect(completions).toBe(2);
    expect(container.textContent).toContain("Completed!");
    expect(container.querySelectorAll(".cell-rainbow")).toHaveLength(0);
  });
});
