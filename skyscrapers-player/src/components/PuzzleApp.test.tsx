// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import type { GenerateResult, SkyscrapersEngine } from "../engine/types";
import { markedMessages, unmarkedWords } from "../testing/marked-messages";
import { PuzzleApp, type PuzzleAppProps } from "./PuzzleApp";

// Lets React know that the updates below are wrapped in act().
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const SOLUTION = [
  [1, 2],
  [2, 1],
];
const GENERATED: GenerateResult = {
  puzzle: {
    n: 2,
    board: SOLUTION.map((row) =>
      row.map(() => ({ value: null, given: false, candidates: new Set() })),
    ),
    clues: { top: [2, 1], bottom: [1, 2], left: [2, 1], right: [1, 2] },
  },
  solution: SOLUTION,
  difficulty: "easy",
};

function engineOf(
  generatePuzzle: SkyscrapersEngine["generatePuzzle"],
): SkyscrapersEngine {
  return {
    generatePuzzle,
    requestHint: () => Promise.resolve(null),
    randomSeed: () => 7n,
  };
}

let container: HTMLDivElement;
let root: Root;

function render(node: ReactNode) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(node));
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function click(label: string) {
  const button = Array.from(container.querySelectorAll("button")).find(
    (b) => b.textContent === label,
  );
  if (!button) throw new Error(`no "${label}" button`);
  await act(async () => button.click());
}

function pickDifficulty(value: string) {
  const select =
    container.querySelector<HTMLSelectElement>("#difficulty-select")!;
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

// Opens the engine's puzzle, and fills it in.
async function complete(props: Partial<PuzzleAppProps>) {
  const engine = engineOf(() => Promise.resolve(GENERATED));
  render(
    <PuzzleApp
      engine={engine}
      initialRequest={{ n: 2, seed: 1n }}
      {...props}
    />,
  );
  await act(async () => {}); // The engine answers.
  const cells = container.querySelectorAll<HTMLElement>(
    "div.cell-size.cursor-pointer",
  );
  SOLUTION.flat().forEach((value, i) => {
    act(() => cells[i].click());
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: `${value}` }));
    });
  });
}

describe("PuzzleApp", () => {
  it("tells the host of a completion, and celebrates it unless told not to", async () => {
    let completions = 0;
    const onComplete = () => completions++;

    await complete({ onComplete });
    expect(completions).toBe(1);
    expect(container.querySelectorAll(".cell-rainbow")).toHaveLength(4);

    act(() => root.unmount());
    container.remove();
    await complete({ onComplete, celebrate: false });
    expect(completions).toBe(2);
    expect(container.textContent).toContain("Completed!");
    expect(container.querySelectorAll(".cell-rainbow")).toHaveLength(0);
  });
});

describe("messages", () => {
  it("are every text of the form, the player and How to Play", async () => {
    const expectNoOther = (shown: string) => {
      expect(container.textContent).toContain(shown);
      expect(unmarkedWords(container)).toEqual([]);
    };
    render(
      <PuzzleApp
        engine={engineOf(() => Promise.resolve(GENERATED))}
        messages={markedMessages}
      />,
    );
    expectNoOther("⟦Size:⟧");
    await click("⟦How to Play⟧");
    expectNoOther("⟦Goal⟧");
    await click("⟦Got it!⟧");

    await click("⟦Generate⟧");
    expect(container.querySelector("h1")?.textContent).toBe("⟦Skyscrapers⟧");
    expectNoOther("⟦Seed: 7⟧");
    await click("?");
    expectNoOther("⟦Goal⟧");
  });

  it("tell a failure on screen anew when they change", async () => {
    // One engine for every render, as the app asks for.
    const engine = engineOf(() =>
      Promise.reject(
        new Error(
          "failed to generate puzzle at target difficulty Master after 100 attempts",
        ),
      ),
    );
    const failure =
      "Couldn't find a master puzzle for size 5 in 100 attempts. Try another seed, a different size, or a lower difficulty.";
    render(<PuzzleApp engine={engine} />);
    pickDifficulty("master");
    await click("Generate");
    expect(container.textContent).toContain(failure);

    act(() =>
      root.render(<PuzzleApp engine={engine} messages={markedMessages} />),
    );
    expect(container.textContent).toContain(`⟦${failure}⟧`);
    expect(container.textContent).toContain("⟦Last seed: 7⟧");
    expect(unmarkedWords(container)).toEqual([]);
  });
});
