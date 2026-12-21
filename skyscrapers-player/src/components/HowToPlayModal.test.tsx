// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { HowToPlayModal } from "./HowToPlayModal";

// Lets React know that the updates below are wrapped in act().
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

// The example board as it reads on screen, a line per row: the grid's items
// in order, with each row's `display: contents` wrapper replaced by its
// cells, six to a line (four cells and a clue on each side). A blank corner
// reads as ".".
function exampleBoard(): string[] {
  const grid = container.querySelector("dialog .inline-grid");
  if (!grid) throw new Error("no example board");
  const items = Array.from(grid.children).flatMap((item) =>
    item.classList.contains("contents") ? Array.from(item.children) : [item],
  );
  const lines: string[] = [];
  for (let i = 0; i < items.length; i += 6) {
    lines.push(
      items
        .slice(i, i + 6)
        .map((item) => item.textContent || ".")
        .join(" "),
    );
  }
  return lines;
}

describe("HowToPlayModal", () => {
  it("shows the clues of its example grid", () => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root.render(<HowToPlayModal onClose={() => {}} />));

    // From the top, the 4 heading the first column hides the rest; from the
    // left, the third row rises all the way.
    expect(exampleBoard()).toEqual([
      ". 1 2 2 3 .",
      "1 4 3 2 1 4",
      "2 2 1 4 3 2",
      "4 1 2 3 4 1",
      "2 3 4 1 2 2",
      ". 2 1 3 2 .",
    ]);
  });
});
