// @vitest-environment happy-dom
import {
  Activity,
  StrictMode,
  act,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import type {
  HintReason,
  HintResult,
  SkyscrapersEngine,
} from "../engine/types";
// From the package's entry, as a host replays a play.
import { createInitialState, defaultMessages, gameReducer } from "../index";
import type { GameAction, Puzzle } from "../state/types";
import { markedMessages, unmarkedWords } from "../testing/marked-messages";
import { HowToPlayModal } from "./HowToPlayModal";
import { Player, type PlayerProps } from "./Player";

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

function findButton(label: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll("button")).find(
    (button) => button.textContent === label,
  );
}

function click(label: string) {
  const button = findButton(label);
  if (!button) throw new Error(`no "${label}" button`);
  act(() => button.click());
}

// Indices into cells() of the selected cells.
function selected(): number[] {
  return cells().flatMap((cell, i) =>
    cell.classList.contains("inset-ring-selected-ring") ? [i] : [],
  );
}

interface DeferredHint {
  resolve: (hint: HintResult | null) => void;
  reject: (reason: unknown) => void;
}

// An engine whose requestHint returns a deferred promise that the test
// settles when it chooses, like an engine answering over IPC or the network
// while the user carries on.
function deferredEngine() {
  const requests: DeferredHint[] = [];
  // Settles a request inside act(), so whatever its result does to the player
  // is rendered before the test looks. `index` picks the request as
  // Array.prototype.at does: by default, the latest.
  const settle = (how: (request: DeferredHint) => void, index: number) =>
    act(async () => how(requests.at(index)!));
  const deferred: SkyscrapersEngine = {
    ...engine,
    requestHint: () =>
      new Promise((resolve, reject) => {
        requests.push({ resolve, reject });
      }),
  };
  return {
    engine: deferred,
    requests,
    resolve: (hint: HintResult | null, index = -1) =>
      settle((r) => r.resolve(hint), index),
    reject: (reason: unknown, index = -1) =>
      settle((r) => r.reject(reason), index),
  };
}

// The step "Place <solution value> at (row, col)" on puzzle A, as a Naked
// Single, sent with each cell's solution value as its only candidate.
function placeHint(row: number, col: number): HintResult {
  return {
    step: {
      technique: "naked-singles",
      actions: [{ kind: "place", row, col, value: SOLUTION_A[row][col] }],
      reason: { kind: "single-candidate", row, col },
    },
    candidates: SOLUTION_A.map((values) => values.map((value) => [value])),
  };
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

describe("celebrate", () => {
  // Completes puzzle A, and returns the elements that move for that.
  function moving(celebrate?: boolean): Element[] {
    render(
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A}
        engine={engine}
        celebrate={celebrate}
      />,
    );
    fill(SOLUTION_A);
    expect(completed()).toBe(true);
    return Array.from(
      container.querySelectorAll(".cell-rainbow, .animate-bounce"),
    );
  }

  it("moves every cell and the message by default", () => {
    expect(moving()).toHaveLength(9 + 1);
  });

  it("moves nothing when it is off, and turns the cells green", () => {
    expect(moving(false)).toEqual([]);
    for (const cell of cells()) {
      expect(cell.classList).toContain("bg-completed-bg");
    }
  });
});

describe("onAction and onHintRequest", () => {
  // Renders puzzle A and collects what the player reports, in order.
  function setup(hintEngine: SkyscrapersEngine = engine) {
    const reported: (GameAction | "hint")[] = [];
    render(
      <StrictMode>
        <Player
          puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
          solution={SOLUTION_A}
          engine={hintEngine}
          onAction={(action) => reported.push(action)}
          onHintRequest={() => reported.push("hint")}
        />
      </StrictMode>,
    );
    return reported;
  }

  it("reports each action once, in order", () => {
    const reported = setup();
    enter(1, 1, 3);
    press("z", { ctrlKey: true });
    press("Escape");
    expect(reported).toEqual([
      { type: "SELECT_CELL", row: 1, col: 1 },
      { type: "SET_VALUE", value: 3 },
      { type: "UNDO" },
      { type: "DESELECT" },
    ]);
  });

  it("reports actions that change nothing", () => {
    const reported = setup();
    // The top-left cell is given, so a digit there leaves it alone.
    enter(0, 0, 2);
    expect(values()[0]).toBe("1");
    expect(reported).toEqual([
      { type: "SELECT_CELL", row: 0, col: 0 },
      { type: "SET_VALUE", value: 2 },
    ]);
  });

  it("reports what Hint does by itself, and each request", async () => {
    const hints = deferredEngine();
    const reported = setup(hints.engine);
    click("Hint");
    expect(reported).toEqual(["hint", { type: "FILL_ALL_CANDIDATES" }]);
    await hints.resolve(placeHint(1, 1));
    // Answering lets go of nothing here: no cell was selected.
    click("Apply");
    expect(reported.at(-1)).toMatchObject({ type: "APPLY_HINT" });

    // A wrong entry makes Hint check the board instead of asking.
    reported.length = 0;
    enter(2, 2, 1);
    click("Hint");
    expect(reported).toEqual([
      { type: "SELECT_CELL", row: 2, col: 2 },
      { type: "SET_VALUE", value: 1 },
      "hint",
      { type: "CHECK" },
    ]);
    expect(hints.requests).toHaveLength(1);
  });

  it("rebuilds the game when the actions are replayed", async () => {
    const hints = deferredEngine();
    const reported = setup(hints.engine);
    const actions = () =>
      reported.filter((entry): entry is GameAction => entry !== "hint");
    enter(0, 1, 2);
    enter(0, 2, 1);
    press("Backspace");
    click("Hint");
    await hints.resolve(placeHint(1, 1));
    click("Apply");
    press("z", { ctrlKey: true });
    press("z", { ctrlKey: true });
    enter(2, 2, 2);

    const replayed = actions().reduce(
      gameReducer,
      createInitialState(puzzleOf(SOLUTION_A, CLUES_A), SOLUTION_A),
    );
    const shown = values();
    replayed.board.forEach((row, r) =>
      row.forEach((cell, c) => {
        // A cell shows its value, or else its memo marks.
        const text =
          cell.value !== null
            ? String(cell.value)
            : [...cell.candidates].sort().join("");
        expect(shown[r * 3 + c]).toBe(text);
      }),
    );
  });

  it("calls the latest functions it was given", () => {
    const calls: string[] = [];
    const puzzle = puzzleOf(SOLUTION_A, CLUES_A);
    const view = (name: string) => (
      <Player
        puzzle={puzzle}
        solution={SOLUTION_A}
        engine={engine}
        onAction={(action) => calls.push(`${name} ${action.type}`)}
        onHintRequest={() => calls.push(`${name} hint`)}
      />
    );
    render(view("first"));
    act(() => cells()[1].click());
    rerender(view("second"));
    press("2");
    click("Hint");
    expect(calls).toEqual([
      "first SELECT_CELL",
      "second SET_VALUE",
      "second hint",
      "second FILL_ALL_CANDIDATES",
    ]);
  });

  it("reports nothing for a hint answered after the puzzle changed", async () => {
    const hints = deferredEngine();
    const reported: GameAction[] = [];
    // A host that records into one log and passes the next puzzle to the
    // same <Player>.
    const view = (solution: number[][], clues: Puzzle["clues"]) => (
      <Player
        puzzle={puzzleOf(solution, clues)}
        solution={solution}
        engine={hints.engine}
        onAction={(action) => reported.push(action)}
      />
    );
    render(view(SOLUTION_A, CLUES_A));
    act(() => cells()[2].click());
    click("Hint");
    rerender(view(SOLUTION_B, CLUES_B));
    reported.length = 0;
    act(() => cells()[4].click());
    // Puzzle A's answer arrives while puzzle B is played.
    await hints.resolve(placeHint(1, 1));
    press("1");
    expect(reported).toEqual([
      { type: "SELECT_CELL", row: 1, col: 1 },
      { type: "SET_VALUE", value: 1 },
    ]);
    expect(values()[4]).toBe("1");
  });

  it("reports nothing for a hint answered after the player is gone", async () => {
    const hints = deferredEngine();
    const reported = setup(hints.engine);
    click("Hint");
    rerender(null);
    reported.length = 0;
    await hints.resolve(placeHint(1, 1));
    expect(reported).toEqual([]);
  });

  it("drops a hint answered while an <Activity> hides the player", async () => {
    const hints = deferredEngine();
    const reported: GameAction[] = [];
    const puzzle = puzzleOf(SOLUTION_A, CLUES_A);
    const view = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Player
          puzzle={puzzle}
          solution={SOLUTION_A}
          engine={hints.engine}
          onAction={(action) => reported.push(action)}
        />
      </Activity>
    );
    render(view("visible"));
    act(() => cells()[2].click());
    click("Hint");
    rerender(view("hidden"));
    reported.length = 0;
    await hints.resolve(placeHint(1, 1));
    rerender(view("visible"));
    expect(reported).toEqual([]);
    expect(container.textContent).not.toContain("Place 3 at R2C2");
    expect(selected()).toEqual([2]);
    // Hint doesn't look busy, so it can be asked again.
    expect(findButton("Hint")?.getAttribute("aria-busy")).not.toBe("true");
  });

  it("reports no key the shortcuts hear while the next puzzle mounts", () => {
    const reported: string[] = [];
    // Presses → in the commit that swaps the puzzle. The old session's window
    // listener is removed only after that commit, by a passive effect's
    // cleanup, so it still hears the key.
    function ArrowDuringCommit({ active }: { active: boolean }) {
      useLayoutEffect(() => {
        if (active) {
          window.dispatchEvent(
            new KeyboardEvent("keydown", { key: "ArrowRight" }),
          );
        }
      }, [active]);
      return null;
    }
    const view = (
      name: string,
      solution: number[][],
      clues: Puzzle["clues"],
    ) => (
      <>
        <Player
          puzzle={puzzleOf(solution, clues)}
          solution={solution}
          engine={engine}
          onAction={(action) => reported.push(`${name} ${action.type}`)}
        />
        <ArrowDuringCommit active={name === "B"} />
      </>
    );
    render(view("A", SOLUTION_A, CLUES_A));
    act(() => cells()[4].click());
    rerender(view("B", SOLUTION_B, CLUES_B));
    expect(reported).toEqual(["A SELECT_CELL"]);
  });

  it("keeps the game going when the host's callbacks throw", () => {
    const errors: unknown[] = [];
    vi.stubGlobal("reportError", (error: unknown) => errors.push(error));
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    const hints = deferredEngine();
    // Say, a host that saves each action and has run out of storage.
    const fail = () => {
      throw new Error("storage is full");
    };
    render(
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A}
        engine={hints.engine}
        onAction={fail}
        onHintRequest={fail}
      />,
    );
    enter(1, 1, 3);
    expect(values()[4]).toBe("3");
    click("Hint");
    expect(hints.requests).toHaveLength(1);
    // The memo marks Hint filled in.
    expect(values()[1]).toBe("2");
    // SELECT_CELL, SET_VALUE, the hint request and FILL_ALL_CANDIDATES.
    expect(errors).toHaveLength(4);
  });

  it("applies an action before those its report sets off", () => {
    const reported: GameAction[] = [];
    render(
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A}
        engine={engine}
        onAction={(action) => {
          reported.push(action);
          // A host that lets go of the cell once it holds a value.
          if (action.type === "SET_VALUE") {
            window.dispatchEvent(
              new KeyboardEvent("keydown", { key: "Escape" }),
            );
          }
        }}
      />,
    );
    enter(1, 1, 3);
    expect(values()[4]).toBe("3");
    expect(selected()).toEqual([]);
    const replayed = reported.reduce(
      gameReducer,
      createInitialState(puzzleOf(SOLUTION_A, CLUES_A), SOLUTION_A),
    );
    expect(replayed.board[1][1].value).toBe(3);
    expect(replayed.selectedCell).toBeNull();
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

describe("a hint that arrives late", () => {
  // Renders puzzle A with an engine whose hints arrive when the test says.
  function setup() {
    const hints = deferredEngine();
    render(
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A}
        engine={hints.engine}
      />,
    );
    return hints;
  }

  // Whether Hint shows that the engine is working on it.
  function busy(): boolean {
    return findButton("Hint")?.getAttribute("aria-busy") === "true";
  }

  const AUTO_FILLED = "Memo marks were filled in automatically";

  it("is shown, and Apply places it", async () => {
    const hints = setup();
    act(() => cells()[2].click());
    click("Hint");
    expect(busy()).toBe(true);
    // Busy, but not disabled, which would drop keyboard focus.
    expect(findButton("Hint")?.disabled).toBe(false);
    await hints.resolve(placeHint(1, 1));
    expect(container.textContent).toContain("Place 3 at R2C2");
    expect(container.textContent).toContain(AUTO_FILLED);
    // The cell selected before asking is let go, so input can't land in it.
    expect(selected()).toEqual([]);
    expect(busy()).toBe(false);
    click("Apply");
    expect(values()[4]).toBe("3");
    expect(findButton("Apply")).toBeUndefined();
  });

  it("is dropped if the board changed while it was computed", async () => {
    const hints = setup();
    click("Hint");
    // Without waiting, the user enters a wrong value where the hint points…
    enter(1, 1, 2);
    // …so there is nothing to wait for.
    expect(busy()).toBe(false);
    await hints.resolve(placeHint(1, 1));
    expect(container.textContent).not.toContain("Place 3 at R2C2");
    expect(findButton("Apply")).toBeUndefined();
    expect(values()[4]).toBe("2");
    expect(selected()).toEqual([4]);
    // Asking again checks the new board first.
    click("Hint");
    expect(container.textContent).toContain("Fix incorrect entries first.");
    expect(hints.requests).toHaveLength(1);
  });

  it("is dropped without letting go of the cell selected before asking", async () => {
    const hints = setup();
    act(() => cells()[4].click());
    click("Hint");
    press("2"); // into the selected cell, which stays selected
    await hints.resolve(placeHint(1, 1));
    expect(findButton("Apply")).toBeUndefined();
    expect(selected()).toEqual([4]);
  });

  it("is dropped if the user completed the board meanwhile", async () => {
    const hints = setup();
    fill(SOLUTION_A, (r, c) => r === 2 && c === 2);
    click("Hint");
    enter(2, 2, SOLUTION_A[2][2]);
    await hints.resolve(placeHint(2, 2));
    expect(completed()).toBe(true);
    expect(container.textContent).not.toContain("Place 2 at R3C3");
  });

  it("is dropped if it fails after an undo", async () => {
    const hints = setup();
    click("Hint"); // fills in memo marks before asking
    press("z", { ctrlKey: true }); // takes them back
    expect(busy()).toBe(false);
    await hints.reject(new Error("engine went away"));
    expect(container.textContent).not.toContain("Hint failed");
    expect(busy()).toBe(false);
  });

  it("is shown after actions that left the board as it was", async () => {
    const hints = setup();
    click("Hint"); // fills in memo marks before asking
    click("Fill memo"); // nothing left to fill
    act(() => cells()[0].click());
    press("2"); // the cell is a given
    expect(busy()).toBe(true);
    await hints.resolve(placeHint(1, 1));
    expect(container.textContent).toContain("Place 3 at R2C2");
    expect(container.textContent).toContain(AUTO_FILLED);
  });

  it("keeps a cell the user selected while waiting", async () => {
    const hints = setup();
    act(() => cells()[2].click());
    click("Hint");
    act(() => cells()[8].click());
    await hints.resolve(placeHint(1, 1));
    expect(container.textContent).toContain("Place 3 at R2C2");
    expect(selected()).toEqual([8]);
  });

  describe("after Hint is clicked again", () => {
    it("is dropped if it comes after the newer answer", async () => {
      const hints = setup();
      click("Hint");
      click("Hint");
      expect(hints.requests).toHaveLength(2);
      await hints.resolve(placeHint(1, 1), 1);
      expect(container.textContent).toContain("Place 3 at R2C2");
      // The first click filled in the memo marks.
      expect(container.textContent).toContain(AUTO_FILLED);
      await hints.resolve(placeHint(2, 2), 0);
      expect(container.textContent).toContain("Place 3 at R2C2");
      expect(container.textContent).not.toContain("Place 2 at R3C3");
    });

    it("is dropped if it comes first, and Hint keeps waiting", async () => {
      const hints = setup();
      click("Hint");
      click("Hint");
      await hints.resolve(placeHint(2, 2), 0);
      expect(container.textContent).not.toContain("Place 2 at R3C3");
      expect(busy()).toBe(true);
      await hints.resolve(placeHint(1, 1), 1);
      expect(container.textContent).toContain("Place 3 at R2C2");
      expect(busy()).toBe(false);
    });
  });

  it("says so if there is no hint", async () => {
    const hints = setup();
    click("Hint");
    await hints.resolve(null);
    expect(container.textContent).toContain("No hint available.");
    expect(container.textContent).toContain(AUTO_FILLED);
    expect(busy()).toBe(false);
  });

  it.each<[string, unknown, string]>([
    ["an Error", new Error("engine went away"), "engine went away"],
    // As some IPC bridges do.
    ["a string", "command next_hint failed", "command next_hint failed"],
    ["nothing", undefined, "undefined"],
  ])(
    "reports a failure if the engine rejects with %s",
    async (_, reason, message) => {
      const hints = setup();
      click("Hint");
      await hints.reject(reason);
      expect(container.textContent).toContain(`Hint failed: ${message}`);
      expect(busy()).toBe(false);
    },
  );
});

describe("the Check and Hint counts", () => {
  // What a screen reader hears about the count beside a button, from the
  // button's description: null while it has none.
  function used(label: string): string | null {
    const id = findButton(label)?.getAttribute("aria-describedby");
    return id ? (document.getElementById(id)?.textContent ?? null) : null;
  }

  function confirmReset() {
    act(() => button("Reset").click());
    const dialog = container.querySelector("dialog[open]");
    if (!dialog) throw new Error("no open dialog");
    const confirm = Array.from(dialog.querySelectorAll("button")).find(
      (b) => b.textContent === "Reset",
    );
    act(() => confirm!.click());
  }

  it("count each check and hint in the play, including the checks Hint runs", async () => {
    const hints = deferredEngine();
    render(
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A}
        engine={hints.engine}
      />,
    );
    expect(used("Check")).toBeNull();
    expect(used("Hint")).toBeNull();

    click("Check");
    expect(used("Check")).toBe("Used 1 time");
    expect(used("Hint")).toBeNull();

    click("Hint");
    await hints.resolve(null);
    expect(used("Hint")).toBe("Used 1 time");

    // A wrong entry makes Hint check the board instead of asking.
    enter(2, 2, 1);
    click("Hint");
    expect(used("Hint")).toBe("Used 2 times");
    expect(used("Check")).toBe("Used 2 times");
  });

  it("stay after Undo and Reset", () => {
    render(
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A}
        engine={engine}
      />,
    );
    enter(1, 1, 1);
    click("Check");
    press("z", { ctrlKey: true });
    expect(values()[4]).toBe("");
    expect(used("Check")).toBe("Used 1 time");
    enter(1, 1, 1);
    confirmReset();
    expect(values()[4]).toBe("");
    expect(used("Check")).toBe("Used 1 time");
  });

  it("start from zero on another puzzle", () => {
    render(
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A}
        engine={engine}
      />,
    );
    click("Check");
    expect(used("Check")).toBe("Used 1 time");
    rerender(
      <Player
        puzzle={puzzleOf(SOLUTION_B, CLUES_B)}
        solution={SOLUTION_B}
        engine={engine}
      />,
    );
    expect(used("Check")).toBeNull();
  });
});

describe("the Highlight picker", () => {
  // The digits Highlight opens, or null while they are closed.
  function panel(): Element | null {
    return container.querySelector(
      '[role="group"][aria-label="Highlight a number"]',
    );
  }

  it("closes on the click of a press outside it, not as the press starts", () => {
    const reported: GameAction[] = [];
    render(
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A}
        engine={engine}
        onAction={(action) => reported.push(action)}
      />,
    );
    act(() => button("Highlight a number").click());
    expect(panel()).not.toBeNull();

    // The open panel takes up room above Check: closing it as the press
    // starts would move Check out from under the pointer before its click.
    const check = button("Check");
    act(() => {
      check.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    expect(panel()).not.toBeNull();

    act(() => check.click());
    expect(reported).toEqual([{ type: "CHECK" }]);
    expect(panel()).toBeNull();
  });
});

describe("assist", () => {
  function setup(
    assist: PlayerProps["assist"],
    hintEngine: SkyscrapersEngine = engine,
  ) {
    const reported: (GameAction | "hint")[] = [];
    const view = (level: PlayerProps["assist"]) => (
      <Player
        puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
        solution={SOLUTION_A}
        engine={hintEngine}
        assist={level}
        onAction={(action) => reported.push(action)}
        onHintRequest={() => reported.push("hint")}
      />
    );
    render(view(assist));
    return {
      reported,
      rerender: (level: PlayerProps["assist"]) => rerender(view(level)),
    };
  }

  it('"check" leaves out Hint', () => {
    setup("check");
    expect(findButton("Check")).toBeDefined();
    expect(findButton("Hint")).toBeUndefined();
  });

  it('"none" leaves out Check and Hint, and keeps Undo and Reset', () => {
    setup("none");
    expect(findButton("Check")).toBeUndefined();
    expect(findButton("Hint")).toBeUndefined();
    expect(findButton("Undo")).toBeDefined();
    expect(findButton("Reset")).toBeDefined();
  });

  it("hides the hint on screen when it leaves Hint out", async () => {
    const hints = deferredEngine();
    const { rerender } = setup("hint", hints.engine);
    click("Hint");
    await hints.resolve(placeHint(1, 1));
    expect(findButton("Apply")).toBeDefined();
    rerender("check");
    expect(findButton("Apply")).toBeUndefined();
    expect(container.textContent).not.toContain("Place 3 at R2C2");
  });

  it("drops a hint that arrives after it leaves Hint out", async () => {
    const hints = deferredEngine();
    const { reported, rerender } = setup("hint", hints.engine);
    act(() => cells()[4].click());
    click("Hint");
    rerender("none");
    reported.length = 0;
    await hints.resolve(placeHint(1, 1));
    // Hidden, the hint would still have deselected the cell.
    expect(selected()).toEqual([4]);
    expect(reported).toEqual([]);
    // And it doesn't come back with Hint.
    rerender("hint");
    expect(findButton("Apply")).toBeUndefined();
  });
});

describe("messages", () => {
  const view = (
    messages: PlayerProps["messages"],
    hintEngine: SkyscrapersEngine = engine,
  ) => (
    <Player
      puzzle={puzzleOf(SOLUTION_A, CLUES_A)}
      solution={SOLUTION_A}
      engine={hintEngine}
      difficulty="hard"
      messages={messages}
      onNewPuzzle={() => {}}
      onShowHowToPlay={() => {}}
    />
  );

  it("are English unless the host passes its own", () => {
    render(view(undefined));
    expect(container.textContent).toContain("Hard");
    expect(
      Array.from(container.querySelectorAll("button"))
        .map((b) => b.getAttribute("aria-label") ?? b.textContent)
        .filter((name) => !/^[\d×]$/.test(name)),
    ).toEqual([
      "How to Play",
      "New puzzle",
      "Clear candidates",
      "Fill memo",
      "Highlight a number",
      "Undo",
      "Reset",
      "Check",
      "Hint",
    ]);
  });

  it("can change only some of the texts", () => {
    render(view({ ...defaultMessages, newPuzzle: "Nouvelle grille" }));
    expect(findButton("Nouvelle grille")).toBeDefined();
    expect(findButton("Undo")).toBeDefined();
  });

  it("are every text the player shows", async () => {
    const hints = deferredEngine();
    const expectNoOther = (shown: string) => {
      expect(container.textContent).toContain(shown);
      expect(unmarkedWords(container)).toEqual([]);
    };
    render(view(markedMessages, hints.engine));
    expectNoOther("⟦Hard⟧");

    click("⟦Highlight⟧");
    click("3");
    expect(
      container.querySelector('[aria-label="⟦Clear highlight⟧"]'),
    ).not.toBeNull();
    expectNoOther("3");

    click("⟦Reset⟧");
    expectNoOther("⟦Reset puzzle?⟧");
    click("⟦Cancel⟧");

    // A step, and each reason for there being none.
    click("⟦Hint⟧");
    await hints.resolve(placeHint(1, 1));
    expectNoOther("⟦R2C2 has only one remaining candidate.⟧");
    click("⟦Apply⟧");
    click("⟦Hint⟧");
    await hints.resolve(null);
    expectNoOther("⟦No hint available.⟧");
    click("⟦Hint⟧");
    await hints.reject(new Error("engine error"));
    expectNoOther("⟦Hint failed: engine error⟧");
    enter(2, 2, 1);
    click("⟦Hint⟧");
    expectNoOther("⟦Fix incorrect entries first.⟧");

    fill(SOLUTION_A);
    expectNoOther("⟦Completed!⟧");
  });

  it("leave out a hint's reason that they have no text for", async () => {
    // As an engine newer than the player may send.
    const hint = placeHint(1, 1);
    hint.step.reason = { kind: "unheard-of" } as unknown as HintReason;
    const hints = deferredEngine();
    render(view(undefined, hints.engine));
    click("Hint");
    await hints.resolve(hint);
    expect(container.textContent).toContain("Place 3 at R2C2");
    click("Apply");
    expect(values()[4]).toBe("3");
  });

  it("can change during a play, which goes on", () => {
    render(view(undefined));
    enter(1, 1, 2);
    click("Hint");
    expect(container.textContent).toContain("Fix incorrect entries first.");

    rerender(view(markedMessages));
    expect(values()[4]).toBe("2");
    // What is on screen changes along with the rest.
    expect(container.textContent).toContain("⟦Fix incorrect entries first.⟧");
    expect(unmarkedWords(container)).toEqual([]);
    click("⟦Undo⟧");
    expect(values()[4]).toBe("");
  });
});
