// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import type { GenerateResult, SkyscrapersEngine } from "../engine/types";
import type { Locale } from "../i18n/locale";
import { PuzzleApp } from "./PuzzleApp";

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

describe("locale", () => {
  it("is that of the form, the player and How to Play", async () => {
    render(
      <PuzzleApp
        engine={engineOf(() => Promise.resolve(GENERATED))}
        locale="ja"
      />,
    );
    const options = Array.from(
      container.querySelectorAll("#difficulty-select option"),
    ).map((option) => option.textContent);
    expect(options).toEqual([
      "指定なし",
      "簡単",
      "普通",
      "難しい",
      "超級",
      "達人級",
    ]);
    await click("遊び方");
    expect(container.querySelector("dialog")?.textContent).toContain(
      "マスの埋め方",
    );
    await click("わかりました");

    await click("問題を作る");
    expect(container.querySelector("h1")?.textContent).toBe("Skyscrapers");
    expect(container.textContent).toContain("簡単");
    expect(container.textContent).toContain("シード：7");
    await click("?");
    expect(container.querySelector("dialog")?.textContent).toContain(
      "マスの埋め方",
    );
  });

  it("is that of a failure on screen, whichever it was when it came", async () => {
    // One engine for every render, as the app asks for.
    const engine = engineOf(() =>
      Promise.reject(
        new Error(
          "failed to generate puzzle at target difficulty Master after 100 attempts",
        ),
      ),
    );
    const view = (locale: Locale) => (
      <PuzzleApp engine={engine} locale={locale} />
    );
    render(view("en"));
    pickDifficulty("master");
    await click("Generate");
    expect(container.textContent).toContain(
      "Couldn't find a master puzzle for size 5 in 100 attempts.",
    );
    act(() => root.render(view("ja")));
    expect(container.textContent).toContain(
      "5×5の「達人級」の問題は、100回試しても見つかりませんでした。",
    );
    expect(container.textContent).toContain("前回のシード：7");
  });
});
