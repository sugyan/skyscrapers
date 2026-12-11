// @vitest-environment happy-dom
import { Activity, StrictMode, act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, onTestFinished } from "vitest";
import type { SkyscrapersEngine } from "../engine/types";
import type { Puzzle } from "../state/types";
import { HowToPlayModal } from "./HowToPlayModal";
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

const SOLUTION_B = [
  [2, 3, 1],
  [3, 1, 2],
  [1, 2, 3],
];
const CLUES_B = {
  top: [2, 1, 3],
  bottom: [2, 2, 1],
  left: [2, 1, 3],
  right: [2, 2, 1],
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

function render(node: ReactNode, parent: ParentNode = document.body) {
  container = document.createElement("div");
  parent.appendChild(container);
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

function values(): string[] {
  return cells().map((cell) => cell.textContent ?? "");
}

// Presses `key` with focus on `target`: like a real key press, the keydown is
// dispatched there and bubbles up to the player's listener on window. Returns
// the event, so a test can see whether the player called preventDefault().
function pressOn(
  target: Element,
  key: string,
  init: KeyboardEventInit = {},
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

// Presses `key` with nothing focused, as after clicking a cell.
function press(key: string, init: KeyboardEventInit = {}) {
  pressOn(document.body, key, init);
}

// Presses `key` in the open dialog: on its first button, where focus starts,
// and on the dialog itself, where clicking its text moves focus.
function pressInDialog(key: string) {
  const dialog = container.querySelector("dialog[open]");
  if (!dialog) throw new Error("no open dialog");
  pressOn(dialog.querySelector("button")!, key);
  pressOn(dialog, key);
}

// The button with this text or aria-label.
function button(name: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll("button")).find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
  );
  if (!found) throw new Error(`no "${name}" button`);
  return found;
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

describe("a different puzzle", () => {
  it("starts over, and completion belongs to the puzzle on screen", () => {
    const calls: string[] = [];
    render(
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A}
        engine={engine}
        onComplete={() => calls.push("A")}
      />,
    );
    enter(1, 1, SOLUTION_A[1][1]);
    // The same <Player>, given the next puzzle without a new key.
    rerender(
      <Player
        puzzle={puzzleOf(SOLUTION_B, CLUES_B)}
        solution={SOLUTION_B}
        engine={engine}
        onComplete={() => calls.push("B")}
      />,
    );
    expect(values()).toEqual(["2", "", "", "", "", "", "", "", ""]);
    fill(SOLUTION_B);
    expect(completed()).toBe(true);
    expect(calls).toEqual(["B"]);
  });

  it("keeps progress when an equal puzzle is passed as new objects", () => {
    const view = () => (
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A.map((row) => [...row])}
        engine={engine}
      />
    );
    render(view());
    enter(1, 1, SOLUTION_A[1][1]);
    rerender(view());
    expect(values()[4]).toBe(String(SOLUTION_A[1][1]));
  });
});

describe("keyboard shortcuts", () => {
  // A key for each shortcut, all of which would act on a selected cell that
  // holds a value and has an undo step. Escape comes last: once it deselected
  // the cell, the keys after it could no longer show that they leaked.
  const SHORTCUT_KEYS: [string, KeyboardEventInit?][] = [
    ["2"],
    ["0"],
    ["Backspace"],
    ["Delete"],
    [" "],
    ["z", { ctrlKey: true }],
    ["z", { metaKey: true }],
    ["Tab"],
    ["ArrowUp"],
    ["ArrowDown"],
    ["ArrowLeft"],
    ["ArrowRight"],
    ["Escape"],
  ];

  it.each<[string, ReactNode]>([
    ["<input>", <input id="field" />],
    ["<textarea>", <textarea id="field" />],
    ["<select>", <select id="field" />],
    ["contenteditable <div>", <div id="field" contentEditable />],
  ])("ignore keys typed into a host page's %s", (_, field) => {
    render(
      <>
        {field}
        <Player
          puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
          solution={SOLUTION_A}
          engine={engine}
        />
      </>,
    );
    // Leaves (1, 1) selected, holding a value, with an undo step.
    enter(1, 1, SOLUTION_A[1][1]);
    const board = values();
    const target = container.querySelector("#field")!;
    for (const [key, init] of SHORTCUT_KEYS) {
      expect(pressOn(target, key, init).defaultPrevented, key).toBe(false);
    }
    expect(values()).toEqual(board);
    // (1, 1) is still selected, in answer mode.
    press("1");
    expect(values()[4]).toBe("1");
  });

  it("ignore keys pressed in the Reset confirmation, which could complete the board behind it", () => {
    let calls = 0;
    render(
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A}
        engine={engine}
        onComplete={() => calls++}
      />,
    );
    fill(SOLUTION_A, (r, c) => r === 2 && c === 2);
    act(() => cells()[8].click());
    act(() => button("Reset").click());
    pressInDialog(String(SOLUTION_A[2][2]));
    expect(values()[8]).toBe("");
    expect(completed()).toBe(false);
    expect(calls).toBe(0);
  });

  it("ignore keys pressed in How to Play", () => {
    // As <PuzzleApp> shows it: beside the player, not inside it.
    render(
      <>
        <Player
          puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
          solution={SOLUTION_A}
          engine={engine}
        />
        <HowToPlayModal onClose={() => {}} />
      </>,
    );
    act(() => cells()[4].click());
    pressInDialog("3");
    expect(values()[4]).toBe("");
  });

  it("still work with focus on one of the player's buttons", () => {
    render(
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A}
        engine={engine}
      />,
    );
    act(() => cells()[4].click());
    pressOn(button("Check"), "3");
    expect(values()[4]).toBe("3");
  });

  it("still work when the player itself is shown in a dialog", () => {
    render(
      <dialog open>
        <Player
          puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
          solution={SOLUTION_A}
          engine={engine}
        />
      </dialog>,
    );
    act(() => cells()[4].click());
    // Clicking a cell focuses the dialog, its nearest focusable ancestor.
    pressOn(container.querySelector("dialog")!, "3");
    expect(values()[4]).toBe("3");
  });

  it("still work when the player is in a shadow root inside a dialog", () => {
    // How a host might keep its own styles apart from the player's.
    const dialog = document.createElement("dialog");
    dialog.open = true;
    const host = dialog.appendChild(document.createElement("div"));
    document.body.appendChild(dialog);
    onTestFinished(() => dialog.remove());
    render(
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A}
        engine={engine}
      />,
      host.attachShadow({ mode: "open" }),
    );
    act(() => cells()[4].click());
    // The key's target is the dialog, where clicking a cell moves focus...
    pressOn(dialog, "3");
    expect(values()[4]).toBe("3");
    // ...or the shadow host, which is what the window listener sees when
    // focus is on one of the player's buttons.
    pressOn(host, "1");
    expect(values()[4]).toBe("1");
  });
});
