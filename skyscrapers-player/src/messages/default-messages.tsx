import type { ReactNode } from "react";
import type {
  CluePosition,
  Difficulty,
  HintAction,
  HintReason,
  Line,
  Technique,
} from "../engine/types";

/** A cell, by its row and column, counted from 1. */
function cell(row: number, col: number): string {
  return `R${row + 1}C${col + 1}`;
}

function cells(cells: readonly [number, number][], between = ", "): string {
  return cells.map(([row, col]) => cell(row, col)).join(between);
}

function line(line: Line): string {
  return "row" in line ? `row ${line.row + 1}` : `column ${line.col + 1}`;
}

function lines(lines: readonly Line[]): string {
  return lines.map(line).join(", ");
}

function clue(clue: CluePosition): string {
  if ("top" in clue) return `top clue of column ${clue.top + 1}`;
  if ("bottom" in clue) return `bottom clue of column ${clue.bottom + 1}`;
  if ("left" in clue) return `left clue of row ${clue.left + 1}`;
  return `right clue of row ${clue.right + 1}`;
}

/** What a step does to the board. */
function actions(actions: readonly HintAction[]): string {
  return actions
    .map(({ kind, row, col, value }) =>
      kind === "place"
        ? `Place ${value} at ${cell(row, col)}`
        : `Eliminate ${value} from ${cell(row, col)}`,
    )
    .join(", ");
}

/** A text for each kind of reason, which gets a reason of that kind. */
type ReasonMessages = {
  [K in HintReason["kind"]]: (
    reason: Extract<HintReason, { kind: K }>,
  ) => string;
};

/**
 * Every text the player shows, in English, the only language in this package.
 * A host shows another language, or other words, by passing its own texts in
 * the same shape as `messages`.
 *
 * A text with values in it is a function that builds the whole sentence, since
 * another language may put them in another order.
 */
export const defaultMessages = {
  title: "Skyscrapers",
  difficulties: {
    easy: "Easy",
    medium: "Medium",
    hard: "Hard",
    expert: "Expert",
    master: "Master",
  } satisfies Record<Difficulty, string>,
  howToPlay: "How to Play",
  newPuzzle: "New puzzle",
  completed: "Completed!",
  close: "Close",
  cancel: "Cancel",

  /** The controls under the board. */
  controls: {
    clearMemo: "Clear candidates",
    fillMemo: "Fill memo",
    highlight: "Highlight",
    highlightNumber: "Highlight a number",
    highlighting: (value: number) => `Highlighting ${value}. Change highlight`,
    clearHighlight: "Clear highlight",
    undo: "Undo",
    reset: "Reset",
    check: "Check",
    hint: "Hint",
    /** How many times Check or Hint was used in this play. */
    used: (times: number) => `Used ${times} ${times === 1 ? "time" : "times"}`,
    resetTitle: "Reset puzzle?",
    resetMessage:
      "All entries and memo marks will be cleared. This cannot be undone.",
  },

  hint: {
    techniques: {
      "naked-singles": "Naked Single",
      "hidden-singles": "Hidden Single",
      "clue-pruning": "Clue Pruning",
      "visibility-analysis": "Visibility Analysis",
      "naked-sets": "Naked Set",
      "x-wing": "X-Wing",
      "xy-chain": "XY-Chain",
      "als-xz": "ALS-XZ",
      "prefix-permutation": "Prefix Permutation",
      "simple-permutation": "Simple Permutation",
      "permutation-enumeration": "Permutation Enumeration",
      "dual-clue-permutation": "Dual-Clue Permutation",
      "simple-forcing-chain": "Simple Forcing Chain",
      "full-forcing-chain": "Full Forcing Chain",
    } satisfies Record<Technique, string>,
    descriptions: {
      "naked-singles": "A cell has only one possible value left.",
      "hidden-singles": "A value fits in only one cell of a row or column.",
      "clue-pruning":
        "An edge clue rules out values that can't be placed without breaking visibility.",
      "visibility-analysis":
        "Combining a clue with placed buildings forces or forbids specific values.",
      "naked-sets":
        "A group of cells in a line shares exactly that many candidates, locking those values to those cells.",
      "x-wing":
        "A value's candidates form a rectangle across two rows/columns, so other cells in those columns/rows can't hold it.",
      "xy-chain":
        "A chain of cells with exactly two candidates each forces a value into one endpoint, so cells sharing a row or column with both ends can drop it.",
      "als-xz":
        "Two cell groups, each one short of being locked to a fixed set of values, share a common value, letting another shared value be eliminated from cells that share a row or column with both groups.",
      "prefix-permutation":
        "Reading out from an edge clue, the cells up to this one already fix how many buildings are visible so far. If every way of filling them makes the clue's count unreachable, the value is ruled out.",
      "simple-permutation":
        "Only one row/column permutation matches the clue, fixing some cells.",
      "permutation-enumeration":
        "Enumerating row/column permutations consistent with a clue rules out candidates that appear in none of them.",
      "dual-clue-permutation":
        "Combining two opposing clues on the same line rules out permutations and their candidates.",
      "simple-forcing-chain":
        "Assuming a value in a cell quickly leads to a contradiction, so it can be removed.",
      "full-forcing-chain":
        "Following a chain of forced consequences from a guess leads to a contradiction.",
    } satisfies Record<Technique, string>,
    cell,
    actions,
    /** Why the solver took a step, in plain language. */
    reasons: {
      "single-candidate": ({ row, col }) =>
        `${cell(row, col)} has only one remaining candidate.`,
      "unique-in-line": (reason) =>
        `${reason.value} can only go in one cell of ${line(reason.line)}.`,
      "set-in-line": (reason) =>
        `In ${line(reason.line)}, the values {${reason.values.join(", ")}} are confined to ${cells(reason.cells)}.`,
      "fish-pattern": (reason) =>
        `Fish pattern on value ${reason.value}: candidates in ${lines(reason.base_lines)} are covered by ${lines(reason.cover_lines)}.`,
      "permutation-elimination": (reason) =>
        `Permutation reasoning on ${line(reason.line)} (${clue(reason.clue)}) rules out the eliminated candidates.`,
      "dual-clue-permutation-elimination": (reason) =>
        `Combining ${clue(reason.clue_a)} and ${clue(reason.clue_b)} on ${line(reason.line)} rules out the eliminated candidates.`,
      "xy-chain-elimination": (reason) =>
        `XY-Chain ${cells(reason.chain, " → ")} forces ${reason.eliminated_value} into one of its endpoints, eliminating it from cells seeing both ends.`,
      "als-xz-elimination": (reason) =>
        `ALS-XZ: groups {${cells(reason.als_a)}} and {${cells(reason.als_b)}} link through ${reason.rcc_value}, forcing ${reason.eliminated_value} into one of them — so ${reason.eliminated_value} is removed from cells seeing both.`,
      "forcing-chain-elimination": (reason) =>
        `Assuming ${reason.assumed_value} at ${cell(...reason.assumed_cell)} leads to a contradiction, so it can be eliminated.`,
      "initial-clue-constraint": (reason) =>
        `The ${clue(reason.clue)} forces this elimination from the start.`,
      "visibility-forcing": (reason) =>
        `Visibility analysis on ${line(reason.line)} (${clue(reason.clue)}) forces this constraint.`,
    } satisfies ReasonMessages,
    /** Above the candidates that the solver sees in each cell of the step. */
    candidates: "Expected candidates",
    confirmed: (value: number) => `confirmed = ${value}`,
    noMarks: "(no marks yet)",
    autoFilled:
      "Memo marks were filled in automatically so the hint could be computed.",
    apply: "Apply",

    // Why there is no hint.
    mistakes: "Fix incorrect entries first.",
    none: "No hint available.",
    failed: (message: string) => `Hint failed: ${message}`,
    autoFilledWithout:
      "Memo marks were filled in automatically while requesting the hint.",
  },

  /** `<PuzzleApp>`'s form, and the seed below the puzzle it made. */
  generate: {
    heading: "Generate",
    size: "Size:",
    sizeName: (n: number) => `${n}x${n}`,
    seed: "Seed:",
    randomSeed: "random",
    difficulty: "Difficulty:",
    anyDifficulty: "Any",
    submit: "Generate",
    generating: "Generating...",
    /** With the engine's own message, whatever its language. */
    failed: (message: string) => message,
    /** `attempts` is null when the engine doesn't say how many it made. */
    notFound: (difficulty: Difficulty, n: number, attempts: string | null) =>
      `Couldn't find a ${difficulty} puzzle for size ${n} in ${attempts === null ? "the configured number of" : attempts} attempts. Try another seed, a different size, or a lower difficulty.`,
    seedOf: (seed: string) => `Seed: ${seed}`,
    lastSeed: (seed: string) => `Last seed: ${seed}`,
  },

  /** How to Play. The example's texts are about the grid that it shows. */
  rules: {
    goal: "Goal",
    goalText: (
      <>
        Fill the grid so that each row and column contains every number from 1
        to <em>n</em> exactly once (where <em>n</em> is the grid size).
      </>
    ) as ReactNode,
    clues: "Clues",
    cluesText: (
      <>
        Each number in the grid represents a building of that height. The clue
        numbers around the edges tell you how many buildings are{" "}
        <strong>visible</strong> when looking along that row or column from that
        direction. A taller building hides all shorter buildings behind it.
      </>
    ) as ReactNode,
    example: "Example",
    exampleText: (
      <>
        Look at the highlighted row{" "}
        <strong className="font-mono">[2, 1, 4, 3]</strong> from the left (clue
        = <strong>2</strong>):
      </>
    ) as ReactNode,
    /** What becomes of each building of the row, in order. */
    exampleBuildings: [
      <>
        <strong>2</strong> — visible (first building)
      </>,
      <>
        <strong>1</strong> — hidden behind 2
      </>,
      <>
        <strong>4</strong> — visible (taller than 2)
      </>,
      <>
        <strong>3</strong> — hidden behind 4
      </>,
    ] as ReactNode[],
    exampleResult: "2 buildings are visible, matching the clue.",
    gotIt: "Got it!",
  },
};

/** Every text the player shows, by the place that shows it. */
export type Messages = typeof defaultMessages;
